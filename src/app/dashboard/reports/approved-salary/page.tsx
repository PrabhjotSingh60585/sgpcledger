'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Filter, ChevronLeft, Type, MoveVertical, LayoutGrid, Printer, Loader2, HardDrive, FileSpreadsheet, Maximize2, Pencil, Save, Check } from 'lucide-react';
import { uploadApprovedSalaryToDriveAction, exportApprovedSalaryToGoogleSheetsAction } from '@/app/actions';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { useFirestore } from '@/firebase/provider';
import { doc, updateDoc } from 'firebase/firestore';
import { generateSecurePdf } from '@/lib/secure-export';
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
    const { salaries, employees, currentUser, currentUserRole, allUsers, employeeGroups, getUserName, currentUserProfile, updateUserProfile, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin } = useData();
    const db = useFirestore();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const router = useRouter();
    
    const userId = searchParams.get('userId');
    const headerFromParams = searchParams.get('header') || 'Approved Bank Sheet';
    
    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const [month, setMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
    const [year, setYear] = React.useState<number>(prevMonthDate.getFullYear());
    const [groupFilter, setGroupFilter] = React.useState('all');
    
    const isAdmin = currentUserRole === 'admin';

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
        let relevantSalaries = salaries.filter(s => s.status === 'approved' && s.month === month && s.year === year);
        
        if (isAdmin) {
            if (selectedUserIdForAdmin) {
                relevantSalaries = relevantSalaries.filter(s => s.branchId === selectedUserIdForAdmin);
            } else if (userId) {
                relevantSalaries = relevantSalaries.filter(s => s.branchId === userId);
            } else {
                relevantSalaries = relevantSalaries.filter(s => s.createdBy !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
            }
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
    }, [salaries, month, year, employees, isAdmin, userId, selectedUserIdForAdmin, groupFilter]);

    const [isEditMode, setIsEditMode] = React.useState(false);
    const [editedSalaries, setEditedSalaries] = React.useState<Record<string, { employeeId?: string; accountNumber?: string; ifscCode?: string; netSalary?: number }>>({});
    const [savingEdits, setSavingEdits] = React.useState(false);

    const grandTotal = React.useMemo(() => {
        return filteredSalaries.reduce((sum, s) => {
            const net = editedSalaries[s.id]?.netSalary !== undefined ? editedSalaries[s.id].netSalary! : Number(s.netSalary || 0);
            return sum + Math.round(net);
        }, 0);
    }, [filteredSalaries, editedSalaries]);

    const handleSaveEdits = async () => {
        const editKeys = Object.keys(editedSalaries);
        if (editKeys.length === 0) {
            setIsEditMode(false);
            return;
        }
        setSavingEdits(true);
        try {
            const promises: Promise<any>[] = [];
            for (const salaryId of editKeys) {
                const edit = editedSalaries[salaryId];
                if (edit.netSalary !== undefined) {
                    promises.push(updateDoc(doc(db, 'salaries', salaryId), { netSalary: edit.netSalary }));
                }
                if (edit.employeeId && (edit.accountNumber !== undefined || edit.ifscCode !== undefined)) {
                    const empUpdate: Record<string, any> = {};
                    if (edit.accountNumber !== undefined) empUpdate.accountNumber = edit.accountNumber;
                    if (edit.ifscCode !== undefined) empUpdate.ifscCode = edit.ifscCode;
                    promises.push(updateDoc(doc(db, 'employees', edit.employeeId), empUpdate));
                }
            }
            await Promise.all(promises);
            toast({
                title: 'Approved Salary Report Updated',
                description: `Successfully saved changes to ${editKeys.length} record(s).`
            });
            setIsEditMode(false);
            setEditedSalaries({});
        } catch (err: any) {
            toast({
                variant: 'destructive',
                title: 'Save Failed',
                description: err?.message || 'Failed to save changes.'
            });
        } finally {
            setSavingEdits(false);
        }
    };

    const [isSavingToDrive, setIsSavingToDrive] = React.useState(false);
    const [isExportingToSheets, setIsExportingToSheets] = React.useState(false);
    const [pdfPreviewUrl, setPdfPreviewUrl] = React.useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = React.useState(false);

    const handleSaveToDrive = async () => {
        const accessToken = currentUserProfile?.gmailAccessToken;
        if (!accessToken) {
            toast({ variant: 'destructive', title: 'Google Drive Auth Required', description: 'Please connect your Google Account in BRS/Receipts settings first.' });
            return;
        }
        if (filteredSalaries.length === 0) return;

        setIsSavingToDrive(true);
        try {
            const doc = new jsPDF({ unit: 'pt', format: 'a4' });
            const pageWidth = doc.internal.pageSize.getWidth();
            
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(headerFromParams.toUpperCase(), pageWidth / 2, 30, { align: 'center' });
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
                    branchName: currentUserProfile?.displayName || headerFromParams || 'SGPC Central Accounts',
                    institutionName: headerFromParams.toUpperCase(),
                    approvalStatus: 'Approved'
                }
            );

            const pdfBase64 = doc.output('datauristring').split(',')[1];
            const fileName = `bank-sheet-${format(new Date(year, month - 1), 'yyyy-MM')}.pdf`;

            const res = await uploadApprovedSalaryToDriveAction({ accessToken, fileName, fileBase64: pdfBase64 });
            if (res.success) {
                toast({ title: 'Saved to Drive', description: `Uploaded successfully as: ${fileName}` });
            } else {
                throw new Error(res.error || 'Upload error');
            }
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Drive Save Failed', description: err.message });
        } finally {
            setIsSavingToDrive(false);
        }
    };

    const handleExportToSheets = async () => {
        const accessToken = currentUserProfile?.gmailAccessToken;
        if (!accessToken) {
            toast({ variant: 'destructive', title: 'Google Sheets Auth Required', description: 'Please connect your Google Account in BRS/Receipts settings first.' });
            return;
        }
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

            const res = await exportApprovedSalaryToGoogleSheetsAction({ accessToken, title, headers, rows });
            if (res.success && res.spreadsheetUrl) {
                toast({ title: 'Exported to Sheets', description: 'Redirecting to your Google Sheet...' });
                window.open(res.spreadsheetUrl, '_blank');
            } else {
                throw new Error(res.error || 'Sheets export error');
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
        doc.text(headerFromParams.toUpperCase(), pageWidth / 2, 30, { align: 'center' });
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
                branchName: currentUserProfile?.displayName || headerFromParams || 'SGPC Central Accounts',
                institutionName: headerFromParams.toUpperCase(),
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
                <div className="flex gap-2 flex-wrap">
                    <Button 
                        variant={isEditMode ? "secondary" : "outline"} 
                        className={cn("rounded-xl font-bold h-10 border-primary/20 shadow-sm", isEditMode && "bg-amber-100 text-amber-900 border-amber-300")}
                        onClick={() => {
                            if (isEditMode) {
                                setEditedSalaries({});
                            }
                            setIsEditMode(!isEditMode);
                        }}
                        disabled={filteredSalaries.length === 0 || savingEdits}
                    >
                        <Pencil className="mr-2 h-4 w-4" />
                        {isEditMode ? 'Cancel Edit' : 'Edit Records'}
                    </Button>
                    {isEditMode && (
                        <Button
                            className="rounded-xl font-bold h-10 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                            onClick={handleSaveEdits}
                            disabled={savingEdits}
                        >
                            {savingEdits ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save Changes
                        </Button>
                    )}
                    <Button variant="outline" className="rounded-xl font-bold h-10 border-primary/20 text-primary shadow-sm" onClick={handleSaveToDrive} disabled={isSavingToDrive || filteredSalaries.length === 0 || isEditMode}>
                        {isSavingToDrive ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <HardDrive className="mr-2 h-4 w-4" />}
                        Save to Drive
                    </Button>
                    <Button variant="outline" className="rounded-xl font-bold h-10 border-primary/20 text-primary shadow-sm" onClick={handleExportToSheets} disabled={isExportingToSheets || filteredSalaries.length === 0 || isEditMode}>
                        {isExportingToSheets ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
                        Export to Sheets
                    </Button>
                    <Button className="rounded-xl font-black h-10 shadow-lg bg-primary text-white" onClick={handleDownload} disabled={filteredSalaries.length === 0 || isEditMode}><Download className="mr-2 h-4 w-4" /> Export for Bank</Button>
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
                            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900 w-32"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    {[2023, 2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>)}
                                </SelectContent>
                            </Select>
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
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredSalaries.length > 0 ? (
                                    filteredSalaries.map((s, index) => {
                                        const employee = getEmployee(s.employeeId);
                                        const curAcc = editedSalaries[s.id]?.accountNumber !== undefined ? editedSalaries[s.id].accountNumber! : (employee?.accountNumber || '');
                                        const curIfsc = editedSalaries[s.id]?.ifscCode !== undefined ? editedSalaries[s.id].ifscCode! : (employee?.ifscCode || '');
                                        const curNet = editedSalaries[s.id]?.netSalary !== undefined ? editedSalaries[s.id].netSalary! : Math.round(s.netSalary || 0);

                                        return (
                                            <TableRow key={s.id} className="border-muted/50 hover:bg-muted/10 print:border-black">
                                                <TableCell className="pl-6 py-4 font-bold text-slate-400 print:text-black">{index + 1}</TableCell>
                                                <TableCell>
                                                    <div className="font-black uppercase tracking-tight text-sm text-slate-900 print:text-black">{employee?.name || 'Unknown'}</div>
                                                    <div className="text-[10px] font-bold text-muted-foreground uppercase print:text-black">{employee?.designation}</div>
                                                </TableCell>
                                                <TableCell className="font-mono font-bold text-slate-600 print:text-black">
                                                    {isEditMode ? (
                                                        <Input
                                                            value={curAcc}
                                                            onChange={e => {
                                                                const val = e.target.value;
                                                                setEditedSalaries(prev => ({
                                                                    ...prev,
                                                                    [s.id]: {
                                                                        ...prev[s.id],
                                                                        employeeId: s.employeeId,
                                                                        accountNumber: val
                                                                    }
                                                                }));
                                                            }}
                                                            placeholder="Account No"
                                                            className="h-8 font-mono font-bold text-xs max-w-[170px] bg-white border-primary/40 shadow-xs"
                                                        />
                                                    ) : (
                                                        employee?.accountNumber || 'N/A'
                                                    )}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs uppercase print:text-black">
                                                    {isEditMode ? (
                                                        <Input
                                                            value={curIfsc}
                                                            onChange={e => {
                                                                const val = e.target.value.toUpperCase();
                                                                setEditedSalaries(prev => ({
                                                                    ...prev,
                                                                    [s.id]: {
                                                                        ...prev[s.id],
                                                                        employeeId: s.employeeId,
                                                                        ifscCode: val
                                                                    }
                                                                }));
                                                            }}
                                                            placeholder="IFSC"
                                                            className="h-8 font-mono font-bold text-xs max-w-[130px] uppercase bg-white border-primary/40 shadow-xs"
                                                        />
                                                    ) : (
                                                        employee?.ifscCode || 'N/A'
                                                    )}
                                                </TableCell>
                                                <TableCell className='text-right font-black text-primary text-base pr-6 print:text-black'>
                                                    {isEditMode ? (
                                                        <Input
                                                            type="number"
                                                            value={curNet}
                                                            onChange={e => {
                                                                const val = Number(e.target.value) || 0;
                                                                setEditedSalaries(prev => ({
                                                                    ...prev,
                                                                    [s.id]: {
                                                                        ...prev[s.id],
                                                                        employeeId: s.employeeId,
                                                                        netSalary: val
                                                                    }
                                                                }));
                                                            }}
                                                            className="h-8 font-mono font-black text-xs text-right max-w-[130px] bg-white border-primary/40 shadow-xs ml-auto"
                                                        />
                                                    ) : (
                                                        currencyFormatter.format(curNet)
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        )
                                    })
                                ) : (
                                    <TableRow><TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic font-medium">No approved records identified for this cycle.</TableCell></TableRow>
                                )}
                            </TableBody>
                            {filteredSalaries.length > 0 && (
                                <TableFooter className="bg-slate-100 border-t-2 border-slate-900 print:bg-transparent print:border-black">
                                    <TableRow className="font-bold text-base hover:bg-slate-100">
                                        <TableCell colSpan={4} className="text-right py-6 font-black uppercase text-[10px] tracking-widest text-slate-500">Portfolio Total</TableCell>
                                        <TableCell className="text-right font-black text-2xl text-primary pr-6">{currencyFormatter.format(grandTotal)}</TableCell>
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
