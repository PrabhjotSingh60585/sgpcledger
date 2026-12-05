'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Filter, ChevronLeft, Type, MoveVertical, LayoutGrid, Printer, Loader2, HardDrive, FileSpreadsheet, Maximize2, Pencil, Save, Check, Lock, Calendar, Trash2 } from 'lucide-react';
import { uploadApprovedSalaryToDriveAction, exportApprovedSalaryToGoogleSheetsAction } from '@/app/actions';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import '../../../../lib/pdf/autotable-compat';
import { useFirestore } from '@/firebase/provider';
import { doc, updateDoc } from 'firebase/firestore';
import { generateSecurePdf } from '@/lib/secure-export';
import { openExcelWorkspaceDialog, openPdfDesignerWorkspace } from '@/lib/desktop-document-workspace';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { useSearchParams, useRouter } from 'next/navigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { Suspense } from 'react';
import type { PdfSettings, Salary, Employee } from '@/lib/types';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { maskAccountNumber } from '@/lib/security/masking';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const defaultPdfSettings: PdfSettings = {
    fontSize: 9,
    cellPadding: 3,
    minCellHeight: 0,
    isHeaderBold: true,
    nameColumnWidth: 150,
    designationColumnWidth: 100,
    contractColumnWidth: 100,
    balanceColumnWidth: 20,
    isAllTextBold: false,
    isAllTextCentered: false,
    srNoColumnWidth: 30,
    amountColumnWidth: 80,
    attendanceColumnWidth: 40,
    deductionColumnWidth: 45,
    netPayColumnWidth: 80,
    lineWidth: 0.2,
};

function ApprovedSalaryReportContent() {
    const { salaries, employees, branches, currentUser, currentUserRole, allUsers, employeeGroups, getUserName, currentUserProfile, updateUserProfile, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin, currentBranchId } = useData();
    const db = useFirestore();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const router = useRouter();
    
    const userId = searchParams.get('userId');
    
    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    
    const profileFy = currentUserProfile?.defaultFinancialYear || (currentUserProfile as any)?.financialYear || '2026-2027';
    const profileFyStartYear = parseInt(profileFy.split('-')[0]) || today.getFullYear();

    const [month, setMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
    const [year, setYear] = React.useState<number>(() => {
        return (prevMonthDate.getMonth() + 1) <= 3 ? profileFyStartYear + 1 : profileFyStartYear;
    });

    React.useEffect(() => {
        const targetYear = month <= 3 ? profileFyStartYear + 1 : profileFyStartYear;
        if (year !== targetYear) {
            setYear(targetYear);
        }
    }, [profileFyStartYear, month, year]);

    const [groupFilter, setGroupFilter] = React.useState('all');
    
    const isAdmin = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser);
    const isBranch = currentUserRole === 'branch';
    const reportBranchId = isAdmin ? selectedUserIdForAdmin || userId : currentBranchId || currentUserProfile?.branchId;
    const school = reportBranchId || !isAdmin
        ? resolveAuthenticatedBranchName(currentUserProfile, branches, reportBranchId, 'School or Institution', allUsers)
        : { name: 'All Branches' };
    const [deletingSalaryId, setDeletingSalaryId] = React.useState<string | null>(null);

    const canDeleteApprovedSalary = (salary: Salary) => {
        if (!isBranch) return false;
        const branches = [
            currentUser?.uid, currentUser?.email, currentUserProfile?.branchId,
            currentUserProfile?.branchCode, currentUserProfile?.email,
        ].filter(Boolean).map(value => String(value).trim().toLowerCase());
        return branches.includes(String(salary.branchId || '').trim().toLowerCase());
    };

    const handleDeleteApprovedSalary = async (salaryId: string) => {
        setDeletingSalaryId(salaryId);
        try {
            const token = await currentUser?.getIdToken(true);
            if (!token) throw new Error('Sign in again to delete an approved salary.');
            const response = await fetch('/api/salary/approved-records/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ salaryId }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.success) throw new Error(result.error || 'Could not delete approved salary.');
            toast({ title: 'Approved Salary Deleted', description: 'Record deleted from the branch; audit backup preserved.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Deletion Blocked', description: error instanceof Error ? error.message : 'Please retry.' });
        } finally {
            setDeletingSalaryId(null);
        }
    };

    const selectedUserSettings = isAdmin && selectedUserIdForAdmin 
        ? allUsers.find(u => u.uid === selectedUserIdForAdmin)?.salaryPdfSettings
        : currentUserProfile?.salaryPdfSettings;
        
    const getInitialSettings = React.useCallback(() => {
        return { ...defaultPdfSettings, ...(selectedUserSettings || {}) };
    }, [selectedUserSettings]);

    const [tempSettings, setTempSettings] = React.useState<PdfSettings>(getInitialSettings());

    React.useEffect(() => {
        setTempSettings(getInitialSettings());
    }, [getInitialSettings, selectedUserIdForAdmin]);

    const handleApplySettings = async () => {
        const userToUpdate = isAdmin && selectedUserIdForAdmin ? allUsers.find(u => u.uid === selectedUserIdForAdmin) : currentUserProfile;
        if (!userToUpdate) return;
        try {
            await updateUserProfile({ salaryPdfSettings: tempSettings }, userToUpdate.uid);
            toast({ title: 'Settings Saved', description: `Your PDF preferences have been recorded.` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error' });
        }
    }

    const getEmployee = (employeeId: string) => {
        return employees.find(e => e.id === employeeId);
    };

    const filteredSalaries = React.useMemo(() => {
        let relevantSalaries = salaries.filter(s => {
            const st = String(s.status || '').toLowerCase().trim();
            return (st === 'approved' || st === 'disbursed') && Number(s.month) === month && Number(s.year) === year;
        });
        
        if (isAdmin) {
            const scopeTarget = selectedUserIdForAdmin || userId;
            if (scopeTarget) {
                const selectedKeys = resolveBranchKeys(scopeTarget, { allUsers, branches, currentUserProfile, currentUser });
                relevantSalaries = relevantSalaries.filter(s => matchesBranchKeys(s, selectedKeys, getEmployee(s.employeeId)?.branchId));
            } else {
                relevantSalaries = relevantSalaries.filter(s => s.createdBy !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
            }
        } else {
            const ownKeys = resolveBranchKeys(currentBranchId || currentUserProfile?.branchId, { allUsers, branches, currentUserProfile, currentUser });
            relevantSalaries = relevantSalaries.filter(s => matchesBranchKeys(s, ownKeys, getEmployee(s.employeeId)?.branchId));
        }

        if (groupFilter !== 'all') {
            const groupEmpIds = employees.filter(e => groupFilter === 'unassigned' ? !e.groupId : e.groupId === groupFilter).map(e => e.id);
            relevantSalaries = relevantSalaries.filter(s => groupEmpIds.includes(s.employeeId));
        }
        
        return relevantSalaries.sort((a, b) => {
            const empA = getEmployee(a.employeeId);
            const empB = b ? getEmployee(b.employeeId) : null;
            if (!empA || !empB) return 0;
            return (empA.srNo || 9999) - (empB.srNo || 9999);
        });
    }, [salaries, month, year, employees, branches, allUsers, isAdmin, userId, selectedUserIdForAdmin, currentBranchId, currentUserProfile, currentUser, groupFilter]);

    const grandTotal = React.useMemo(() => {
        return filteredSalaries.reduce((sum, s) => sum + Math.round(Number(s.netSalary || 0)), 0);
    }, [filteredSalaries]);

    const [isSavingToDrive, setIsSavingToDrive] = React.useState(false);
    const [isExportingToSheets, setIsExportingToSheets] = React.useState(false);
    const [pdfPreviewUrl, setPdfPreviewUrl] = React.useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = React.useState(false);

    const handleSaveToDrive = async () => {
        if (filteredSalaries.length === 0) return;

        setIsSavingToDrive(true);
        try {
            const doc = new jsPDF({ unit: 'pt', format: 'a4' });
            const pageWidth = doc.internal.pageSize.getWidth();
            
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(school.name.toUpperCase(), pageWidth / 2, 30, { align: 'center' });
            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            doc.text(`APPROVED BANK SHEET FOR THE MONTH OF ${format(new Date(year, month - 1), 'MMMM yyyy').toUpperCase()}`, pageWidth / 2, 45, { align: 'center' });

            const head = [['#', 'Employee Name', 'Designation', 'Account Number', 'IFSC Code', 'Amount']];
            const body = filteredSalaries.map((s, index) => {
                const employee = getEmployee(s.employeeId);
                return [
                    index + 1,
                    employee?.name || 'Unknown',
                    employee?.designation || 'N/A',
                    employee?.accountNumber || 'N/A',
                    employee?.ifscCode || 'N/A',
                    currencyFormatter.format(Math.round(s.netSalary)),
                ]
            });
            const foot = [['', '', '', '', 'GRAND TOTAL', currencyFormatter.format(Math.round(grandTotal))]];

            (doc as any).autoTable({
                head, body, foot, startY: 60, theme: 'grid',
                styles: { fontSize: tempSettings.fontSize, cellPadding: tempSettings.cellPadding, lineWidth: tempSettings.lineWidth || 0.2, lineColor: [0, 0, 0] },
                headStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] },
                footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] },
                columnStyles: { 5: { halign: 'right' } }
            });

            const signatureY = doc.internal.pageSize.getHeight() - 40;
            const sigColWidth = pageWidth / 3;
            doc.text('Accountant', sigColWidth * 0.5, signatureY, { align: 'center' });
            doc.text('Principal', sigColWidth * 1.5, signatureY, { align: 'center' });
            doc.text('Secretary Education', sigColWidth * 2.5, signatureY, { align: 'center' });

            await generateSecurePdf(
                db,
                doc,
                `Approved Bank Disbursement Sheet - ${format(new Date(year, month - 1), 'MMMM yyyy')}`,
                currentUserProfile?.uid || 'system',
                currentUserProfile?.branchId || 'central',
                {
                    creatorName: currentUserProfile?.displayName || 'Finance Incharge',
                    creatorEmail: currentUserProfile?.email || '',
                    branchName: school.name,
                    institutionName: school.name.toUpperCase(),
                    approvalStatus: 'Approved'
                }
            );

            const pdfBase64 = doc.output('datauristring').split(',')[1];
            const fileName = `bank-sheet-${format(new Date(year, month - 1), 'yyyy-MM')}.pdf`;

            const idToken = currentUser ? await currentUser.getIdToken() : '';
            const proxyRes = await fetch('/api/google-drive/proxy', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
                },
                body: JSON.stringify({ action: 'save-pdf-base64', fileName, fileBase64: pdfBase64 }),
            });
            const res = await proxyRes.json();
            if (proxyRes.ok && res.success) {
                toast({ title: 'Saved to Drive', description: `Uploaded successfully as: ${fileName}` });
            } else {
                throw new Error(res.error || 'Connect your institutional Google Account in Integrations first.');
            }
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Drive Save Failed', description: err.message });
        } finally {
            setIsSavingToDrive(false);
        }
    };

    const handleExportToSheets = async () => {
        if (filteredSalaries.length === 0) return;

        setIsExportingToSheets(true);
        try {
            const title = `Approved Salary - ${format(new Date(year, month - 1), 'MMMM yyyy')}`;
            const headers = ['Sr No', 'Employee Name', 'Designation', 'Account Number', 'IFSC Code', 'Net Salary'];
            
            const rows = filteredSalaries.map((s, index) => {
                const employee = getEmployee(s.employeeId);
                return [
                    String(index + 1),
                    employee?.name || 'Unknown',
                    employee?.designation || 'N/A',
                    employee?.accountNumber || 'N/A',
                    employee?.ifscCode || 'N/A',
                    String(Math.round(s.netSalary)),
                ];
            });

            const totalRowIdx = rows.length + 2;
            rows.push([
                '', '', '', '', 'GRAND TOTAL',
                `=SUM(F2:F${totalRowIdx - 1})`
            ]);

            const idToken = currentUser ? await currentUser.getIdToken() : '';
            const proxyRes = await fetch('/api/google-drive/proxy', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
                },
                body: JSON.stringify({ action: 'export-sheets', title, headers, rows }),
            });
            const res = await proxyRes.json();
            if (proxyRes.ok && res.success && res.spreadsheetUrl) {
                toast({ title: 'Exported to Sheets', description: 'Redirecting to your Google Sheet...' });
                window.open(res.spreadsheetUrl, '_blank');
            } else {
                throw new Error(res.error || 'Connect your institutional Google Account in Integrations first.');
            }
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Sheets Export Failed', description: err.message });
        } finally {
            setIsExportingToSheets(false);
        }
    };

    const handleDownload = async () => {
        if (filteredSalaries.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'No approved records found.' });
            return;
        }

        const doc = new jsPDF({ unit: 'pt', format: 'a4' });
        const pageWidth = doc.internal.pageSize.getWidth();
        
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(school.name.toUpperCase(), pageWidth / 2, 30, { align: 'center' });
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`APPROVED BANK SHEET FOR THE MONTH OF ${format(new Date(year, month - 1), 'MMMM yyyy').toUpperCase()}`, pageWidth / 2, 45, { align: 'center' });

        const head = [['#', 'Employee Name', 'Designation', 'Account Number', 'IFSC Code', 'Amount']];
        const body = filteredSalaries.map((s, index) => {
            const employee = getEmployee(s.employeeId);
            return [
                index + 1,
                employee?.name || 'Unknown',
                employee?.designation || 'N/A',
                employee?.accountNumber || 'N/A',
                employee?.ifscCode || 'N/A',
                currencyFormatter.format(Math.round(s.netSalary)),
            ]
        });

        const foot = [['', '', '', '', 'GRAND TOTAL', currencyFormatter.format(Math.round(grandTotal))]];

        (doc as any).autoTable({
            head, body, foot, startY: 60, theme: 'grid',
            styles: { fontSize: tempSettings.fontSize, cellPadding: tempSettings.cellPadding, lineWidth: tempSettings.lineWidth || 0.2, lineColor: [0, 0, 0] },
            headStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] },
            footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] },
            columnStyles: { 5: { halign: 'right' } }
        });

        const signatureY = doc.internal.pageSize.getHeight() - 40;
        const sigColWidth = pageWidth / 3;
        doc.text('Accountant', sigColWidth * 0.5, signatureY, { align: 'center' });
        doc.text('Principal', sigColWidth * 1.5, signatureY, { align: 'center' });
        doc.text('Secretary Education', sigColWidth * 2.5, signatureY, { align: 'center' });

        await generateSecurePdf(
            db,
            doc,
            `Approved Bank Disbursement Sheet - ${format(new Date(year, month - 1), 'MMMM yyyy')}`,
            currentUserProfile?.uid || 'system',
            currentUserProfile?.branchId || 'central',
            {
                creatorName: currentUserProfile?.displayName || 'Finance Incharge',
                creatorEmail: currentUserProfile?.email || '',
                branchName: school.name,
                institutionName: school.name.toUpperCase(),
                approvalStatus: 'Approved'
            }
        );
        const fileName = `approved-bank-sheet-${format(new Date(year, month - 1), 'yyyy-MM')}.pdf`;
        doc.save(fileName);
        const dataUri = doc.output('datauristring');
        setPdfPreviewUrl(dataUri);
        toast({
            title: `Bank Sheet Downloaded`,
            description: `Bank sheet with verification QR code downloaded and preview opened.`
        });
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500">
            <div className="flex items-center justify-between no-print flex-wrap gap-4">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full h-10 w-10 border shadow-sm text-slate-900"><ChevronLeft className="h-6 w-6" /></Button>
                    <h1 className="text-3xl font-black tracking-tighter text-slate-900 uppercase">Bank Submission Matrix</h1>
                </div>
                <div className="flex gap-2 flex-wrap items-center">
                    <Badge variant="outline" className="h-10 rounded-xl px-3.5 bg-emerald-50 text-emerald-800 border-emerald-300 font-black text-xs uppercase flex items-center gap-1.5 shadow-xs">
                        <Lock className="h-3.5 w-3.5 text-emerald-600" /> {isBranch ? 'Sanctioned Records • Audited Corrections' : 'Read-Only Sanctioned Records'}
                    </Badge>
                    <Button variant="outline" className="rounded-xl font-bold h-10 border-primary/20 text-primary shadow-sm" onClick={handleSaveToDrive} disabled={isSavingToDrive || filteredSalaries.length === 0}>
                        {isSavingToDrive ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <HardDrive className="mr-2 h-4 w-4" />}
                        Save to Drive
                    </Button>
                    <Button variant="outline" className="rounded-xl font-bold h-10 border-primary/20 text-primary shadow-sm" onClick={handleExportToSheets} disabled={isExportingToSheets || filteredSalaries.length === 0}>
                        {isExportingToSheets ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
                        Export to Sheets
                    </Button>
                    <Button
                        variant="outline"
                        className="rounded-xl font-bold h-10 border-emerald-600/30 text-emerald-700 shadow-sm"
                        disabled={filteredSalaries.length === 0}
                        onClick={() => {
                            const period = format(new Date(year, month - 1), 'MMMM yyyy');
                            openExcelWorkspaceDialog({
                                title: `Approved Salary Bank Sheet — ${period}`,
                                fileName: `approved-bank-sheet-${format(new Date(year, month - 1), 'yyyy-MM')}.xlsx`,
                                branchId: reportBranchId || 'central',
                                reportPayload: {
                                    filename: `approved-bank-sheet-${format(new Date(year, month - 1), 'yyyy-MM')}`,
                                    metadata: { title: 'Approved Bank Disbursement Sheet', branchName: school.name, branchAddress: school.address, branchCode: school.code, sessionOrPeriod: period, status: 'Approved' },
                                    tableData: {
                                        columns: [
                                            { id: 'sr', header: 'Sr No', type: 'number', align: 'center' },
                                            { id: 'name', header: 'Employee Name', type: 'text' },
                                            { id: 'designation', header: 'Designation', type: 'text' },
                                            { id: 'account', header: 'Account Number', type: 'text' },
                                            { id: 'ifsc', header: 'IFSC Code', type: 'text' },
                                            { id: 'net', header: 'Net Salary (INR)', type: 'currency', align: 'right' },
                                        ],
                                        rows: filteredSalaries.map((s, idx) => {
                                            const emp = getEmployee(s.employeeId);
                                            return {
                                                sr: idx + 1,
                                                name: emp?.name || 'Unknown',
                                                designation: emp?.designation || 'N/A',
                                                account: emp?.accountNumber || 'N/A',
                                                ifsc: emp?.ifscCode || 'N/A',
                                                net: Math.round(s.netSalary || 0),
                                            };
                                        }),
                                        totalsRow: { sr: '', name: 'GRAND TOTAL', designation: '', account: '', ifsc: '', net: grandTotal },
                                    },
                                },
                            });
                        }}
                    >
                        <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel 2.0
                    </Button>
                    <Button
                        variant="outline"
                        className="rounded-xl font-bold h-10 border-primary/20 text-primary shadow-sm"
                        disabled={filteredSalaries.length === 0}
                        onClick={() => {
                            const period = format(new Date(year, month - 1), 'MMMM yyyy');
                            openPdfDesignerWorkspace({
                                title: `Approved Bank Sheet — ${period}`,
                                branchId: reportBranchId || 'central',
                                payload: {
                                    filename: `bank-sheet-${format(new Date(year, month - 1), 'yyyy-MM')}`,
                                    metadata: { title: 'Approved Bank Disbursement Sheet', branchName: school.name, branchAddress: school.address, branchCode: school.code, sessionOrPeriod: period, status: 'Approved' },
                                    tableData: {
                                        columns: [
                                            { id: 'sr', header: '#', type: 'number', align: 'center' },
                                            { id: 'name', header: 'Employee Name', type: 'text' },
                                            { id: 'designation', header: 'Designation', type: 'text' },
                                            { id: 'account', header: 'Account Number', type: 'text' },
                                            { id: 'ifsc', header: 'IFSC Code', type: 'text' },
                                            { id: 'net', header: 'Amount', type: 'currency', align: 'right' },
                                        ],
                                        rows: filteredSalaries.map((s, idx) => {
                                            const emp = getEmployee(s.employeeId);
                                            return {
                                                sr: idx + 1,
                                                name: emp?.name || 'Unknown',
                                                designation: emp?.designation || 'N/A',
                                                account: emp?.accountNumber || 'N/A',
                                                ifsc: emp?.ifscCode || 'N/A',
                                                net: Math.round(s.netSalary || 0),
                                            };
                                        }),
                                        totalsRow: { sr: '', name: 'GRAND TOTAL', designation: '', account: '', ifsc: '', net: Math.round(grandTotal) },
                                    },
                                },
                            });
                        }}
                    >
                        <Printer className="mr-2 h-4 w-4" /> PDF Designer
                    </Button>
                    <Button className="rounded-xl font-black h-10 shadow-lg bg-primary text-white" onClick={handleDownload} disabled={filteredSalaries.length === 0}><Download className="mr-2 h-4 w-4" /> Export for Bank</Button>
                </div>
            </div>
            
            <Card className="no-print rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm overflow-hidden text-slate-900">
                <CardContent className="p-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 text-slate-900">
                    {isAdmin && (
                        <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Branch Scope</Label>
                            <Select value={selectedUserIdForAdmin || 'all'} onValueChange={(v) => setSelectedUserIdForAdmin(v === 'all' ? null : v)}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    <SelectItem value="all">All Branches</SelectItem>
                                    {safeNonAdminUsers.map(u => <SelectItem key={u.uid} value={u.uid}>{u.displayName}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="grid gap-2 lg:col-span-2 text-slate-900">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Period Cycle</Label>
                        <div className="flex gap-2">
                            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900 flex-1"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    {Array.from({ length: 12 }, (_, i) => (<SelectItem key={i + 1} value={String(i + 1)} className="font-bold">{format(new Date(0, i), 'MMMM')}</SelectItem>))}
                                </SelectContent>
                            </Select>
                            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-2xl h-11 text-slate-700 shadow-inner">
                                <Lock className="h-3.5 w-3.5 text-slate-400" />
                                <div className="flex flex-col">
                                    <span className="text-[7px] font-black uppercase text-slate-400 tracking-wider">Financial Year</span>
                                    <span className="text-xs font-black text-slate-800">FY {profileFy} (Auto)</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="grid gap-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Group Filter</Label>
                        <Select value={groupFilter} onValueChange={setGroupFilter}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue placeholder="All" /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                <SelectItem value="all" className="font-bold italic">Institutional View</SelectItem>
                                <SelectItem value="unassigned" className="font-bold">Unassigned Staff</SelectItem>
                                {employeeGroups.sort((a,b)=>(a.srNo||999)-(b.srNo||999)).map(g => (
                                    <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

             <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden print:border-none print:shadow-none bg-white text-slate-900">
                <CardHeader className="bg-slate-900 text-white py-6 flex-row items-center justify-between no-print">
                    <div>
                        <CardTitle className="text-xl font-black">Authorized Submission Table</CardTitle>
                        <CardDescription className="text-white/60 font-medium">Verified disbursements for {format(new Date(year, month - 1), 'MMMM yyyy')}.</CardDescription>
                    </div>
                    <div className="text-right">
                        <p className="text-[10px] font-black uppercase tracking-widest text-white/40">Total Disbursement</p>
                        <p className="text-3xl font-black tracking-tighter text-white">{currencyFormatter.format(grandTotal)}</p>
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-8">
                    <div className="text-center space-y-1 mb-8 hidden print:block border-b-4 border-double border-black pb-6">
                        <h2 className='text-2xl font-black uppercase tracking-tighter'>{currentUserProfile?.displayName}</h2>
                        <p className="text-xs font-bold">{currentUserProfile?.subheader}</p>
                        <h3 className='text-lg font-black underline pt-4 uppercase'>APPROVED BANK SHEET - {format(new Date(year, month - 1), 'MMMM yyyy').toUpperCase()}</h3>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border-2 border-dashed print:border-black print:rounded-none">
                        <Table style={{ fontSize: `${tempSettings.fontSize}pt` }}>
                            <TableHeader className="bg-muted/50 print:bg-transparent">
                                <TableRow className="border-none print:border-b print:border-black">
                                    <TableHead className="font-black text-[10px] uppercase pl-6 text-slate-900">Sr.</TableHead>
                                    <TableHead className="font-black text-[10px] uppercase text-slate-900">Staff Identity</TableHead>
                                    <TableHead className="font-black text-[10px] uppercase text-slate-900">A/C Number</TableHead>
                                    <TableHead className="font-black text-[10px] uppercase text-slate-900">IFSC Code</TableHead>
                                    <TableHead className='text-right font-black text-[10px] uppercase pr-6 text-slate-900'>Disbursement</TableHead>
                                    {isBranch && <TableHead className="no-print text-right font-black text-[10px] uppercase pr-6 text-slate-900">Actions</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredSalaries.length > 0 ? (
                                    filteredSalaries.map((s, index) => {
                                        const employee = getEmployee(s.employeeId);
                                        return (
                                            <TableRow key={s.id} className="border-muted/50 hover:bg-muted/10 print:border-black">
                                                <TableCell className="pl-6 py-4 font-bold text-slate-400 print:text-black">{index + 1}</TableCell>
                                                <TableCell>
                                                    <div className="font-black uppercase tracking-tight text-sm text-slate-900 print:text-black">{employee?.name || 'Unknown'}</div>
                                                    <div className="text-[10px] font-bold text-muted-foreground uppercase print:text-black">{employee?.designation}</div>
                                                </TableCell>
                                                <TableCell className="font-mono font-bold text-slate-600 print:text-black">
                                                    <span className="print:hidden">{maskAccountNumber(employee?.accountNumber)}</span>
                                                    <span className="hidden print:inline">{employee?.accountNumber || 'N/A'}</span>
                                                </TableCell>
                                                <TableCell className="font-mono text-xs uppercase print:text-black">
                                                    {employee?.ifscCode || 'N/A'}
                                                </TableCell>
                                                <TableCell className='text-right font-black text-primary text-base pr-6 print:text-black tabular-nums'>
                                                    {currencyFormatter.format(Math.round(s.netSalary || 0))}
                                                </TableCell>
                                                {isBranch && <TableCell className="no-print text-right pr-6">
                                                    {canDeleteApprovedSalary(s) ? (
                                                        <AlertDialog>
                                                            <AlertDialogTrigger asChild>
                                                                <Button variant="outline" size="sm" disabled={deletingSalaryId !== null} className="h-8 rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50 font-bold text-[10px]">
                                                                    {deletingSalaryId === s.id ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1 h-3.5 w-3.5" />} Delete
                                                                </Button>
                                                            </AlertDialogTrigger>
                                                            <AlertDialogContent>
                                                                <AlertDialogHeader>
                                                                    <AlertDialogTitle>Delete Approved Salary?</AlertDialogTitle>
                                                                    <AlertDialogDescription>
                                                                        Delete the approved salary for {employee?.name || 'this staff member'} ({s.month}/{s.year})? Only records without posted payroll journals can be deleted. An audit backup will be retained.
                                                                    </AlertDialogDescription>
                                                                </AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                    <AlertDialogAction className="bg-destructive text-white" onClick={() => handleDeleteApprovedSalary(s.id)}>Delete Record</AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
                                                    ) : <span className="text-[10px] text-muted-foreground">Protected</span>}
                                                </TableCell>}
                                            </TableRow>
                                        )
                                    })
                                ) : (
                                    <TableRow><TableCell colSpan={isBranch ? 6 : 5} className="h-64 text-center text-muted-foreground italic font-medium">No approved records identified for this cycle.</TableCell></TableRow>
                                )}
                            </TableBody>
                            {filteredSalaries.length > 0 && (
                                <TableFooter className="bg-slate-100 border-t-2 border-slate-900 print:bg-transparent print:border-black">
                                    <TableRow className="font-bold text-base hover:bg-slate-100">
                                        <TableCell colSpan={4} className="text-right py-6 font-black uppercase text-[10px] tracking-widest text-slate-500">Portfolio Total</TableCell>
                                        <TableCell className="text-right font-black text-2xl text-primary pr-6">{currencyFormatter.format(grandTotal)}</TableCell>
                                        {isBranch && <TableCell className="no-print" />}
                                    </TableRow>
                                </TableFooter>
                            )}
                        </Table>
                    </div>

                    <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-8 px-4 font-black uppercase text-[10px] tracking-widest text-center print:text-black">
                        <div className="space-y-4">
                            <div className="h-px w-full bg-slate-200 print:bg-black" />
                            <span>Accountant</span>
                        </div>
                        <div className="space-y-4">
                            <div className="h-px w-full bg-slate-200 print:bg-black" />
                            <span>Principal</span>
                        </div>
                        <div className="space-y-4">
                            <div className="h-px w-full bg-slate-200 print:bg-black" />
                            <span>Secretary Education</span>
                        </div>
                    </div>
                </CardContent>
             </Card>

            <Dialog open={!!pdfPreviewUrl} onOpenChange={(o) => { if(!o) { setPdfPreviewUrl(null); setIsFullscreen(false); } }}>
                <DialogContent className={cn(
                    "p-0 overflow-hidden flex flex-col transition-all duration-200 ease-in-out",
                    isFullscreen 
                        ? "max-w-none w-screen h-screen m-0 rounded-none border-none" 
                        : "max-w-7xl w-full h-[92vh] rounded-3xl border-none shadow-2xl"
                )}>
                    <DialogHeader className="p-4 border-b bg-white dark:bg-slate-900 shrink-0 flex flex-row items-center justify-between pr-12">
                        <div className="flex flex-col text-left space-y-1.5">
                            <DialogTitle>Document Preview</DialogTitle>
                            <DialogDescription>Preview the generated PDF securely inside the application.</DialogDescription>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsFullscreen(!isFullscreen)}
                            className="rounded-xl font-bold text-xs gap-1.5 shadow-sm hidden md:flex h-8"
                        >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                        </Button>
                    </DialogHeader>
                    <div className="w-full h-full flex-1 bg-slate-100 dark:bg-slate-800">
                        {pdfPreviewUrl && <iframe src={pdfPreviewUrl} className="w-full h-full border-0" title="PDF Preview" />}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function ApprovedSalaryReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Bank Registry...</p>
            </div>
        </div>
    }>
      <ApprovedSalaryReportContent />
    </Suspense>
  )
}
