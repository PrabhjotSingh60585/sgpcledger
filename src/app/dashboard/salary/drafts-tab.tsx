'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, UserProfile, Employee, AdvanceProof } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, Send, ArrowRight, Upload, Camera, FileText, CheckCircle2, Search, FileSearch, ChevronRight, RefreshCw, Landmark, FileSpreadsheet, Zap, QrCode, Download, Printer, Loader2, Settings2, CalendarDays } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import * as XLSX from 'xlsx';
import { exportSalariesToExcel, exportSalariesToPdf } from '@/lib/salary-export-helpers';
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SalaryTable, GroupEvidenceHub } from './full-review-tab';
import { format, getDaysInMonth } from 'date-fns';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import { DraftSalaryOverrideDialog } from '@/components/salary/draft-salary-override-dialog';
import { StatutoryPaymentDialog } from '@/components/salary/statutory-payment-dialog';
import { AttendanceSpreadsheetDialog } from '@/components/salary/attendance-spreadsheet-dialog';
import { ExportStaffExcelDialog } from '@/components/salary/export-staff-excel-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SalaryPdfFormattingDialog } from '@/components/salary/salary-pdf-formatting-dialog';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { generateSecurePdf } from '@/lib/secure-export';
import {
  DEFAULT_SALARY_PDF_LAYOUT,
  getSalaryPdfDensityScale,
  getSalaryPdfLayoutSettings,
  saveSalaryPdfLayoutSettings,
  type SalaryPdfLayoutSettings,
} from '@/lib/salary-pdf-settings';

import { dispatchSalaryStatusUpdateEmailAction } from '@/app/actions';

export default function DraftsTab({ onEdit, onRowClick, selectedRowId }: { onEdit?: (salaryId: string) => void; onRowClick?: (id: string) => void; selectedRowId?: string | null; }) {
  const { salaries, employees, currentUser, deleteSalary, updateSalaryStatus, currentUserRole, employeeGroups, deleteAllDraftSalaries, submitAllDraftsForApproval, currentUserProfile, getUserName, updateAllDraftsToReview, allUsers } = useData();
  const { toast } = useToast();
  const db = useFirestore();
  const [groupFilter, setGroupFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
  const [overrideSalaryId, setOverrideSalaryId] = React.useState<string | null>(null);
  const [statutoryDialogOpen, setStatutoryDialogOpen] = React.useState(false);
  const [spreadsheetOpen, setSpreadsheetOpen] = React.useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = React.useState<string | null>(null);
  const [pdfPreviewTitle, setPdfPreviewTitle] = React.useState<string>('Preliminary Draft Salary Bill (Verified with QR Code)');
  const [pdfPreviewFilename, setPdfPreviewFilename] = React.useState<string>('Draft_Salary_Bill.pdf');
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
  const [pdfLayoutDialogOpen, setPdfLayoutDialogOpen] = React.useState(false);
  const [pdfLayoutSettings, setPdfLayoutSettings] = React.useState<SalaryPdfLayoutSettings>(getSalaryPdfLayoutSettings);
  const [isExportingExcel, setIsExportingExcel] = React.useState(false);
  const isAdmin = currentUserRole === 'admin';

  const today = new Date();
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const [startMonth, setStartMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
  const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1); 
  const [year, setYear] = React.useState<number>(today.getFullYear());

  const getEmployee = (employeeId: string) => {
    return (employees || []).find(e => e.id === employeeId);
  };
  
  const userSalaries = React.useMemo(() => {
    let records = (salaries || []).filter(s => {
        const salaryDate = new Date(s.year, s.month - 1);
        const rangeStart = new Date(year, startMonth - 1);
        const rangeEnd = new Date(year, endMonth - 1);
        const isCorrectPeriod = salaryDate >= rangeStart && salaryDate <= rangeEnd;
        const isDraft = s.status === 'draft' || s.status === 'review';
        return isCorrectPeriod && isDraft;
    });

    const isBabaAjapal = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');
    if (currentUserRole !== 'admin' || isBabaAjapal) {
      records = records.filter(s => 
        (currentUserProfile?.branchId && s.branchId === currentUserProfile.branchId) ||
        s.createdBy === currentUser?.uid ||
        (isBabaAjapal && (s.branchId === 'babaajapalsingh@gmail.com' || s.createdBy === currentUser?.uid))
      );
    }
    
    if (groupFilter !== 'all') {
        const groupEmployeeIds = (employees || [])
          .filter(e => groupFilter === 'unassigned' ? !e.groupId : e.groupId === groupFilter)
          .map(e => e.id);
        records = records.filter(s => groupEmployeeIds.includes(s.employeeId));
    }

    if (selectedEmployeeIds.length > 0) {
        records = records.filter(s => selectedEmployeeIds.includes(s.employeeId));
    }

    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        records = records.filter(s => {
            const emp = getEmployee(s.employeeId);
            return emp?.name.toLowerCase().includes(q) || emp?.srNo?.toString().includes(q);
        });
    }

    return records.sort((a,b) => (getEmployee(a.employeeId)?.srNo || 9999) - (getEmployee(b.employeeId)?.srNo || 9999));
  }, [salaries, groupFilter, employees, searchQuery, startMonth, endMonth, year, selectedEmployeeIds, currentUserRole, currentUser, currentUserProfile]);

  const handleExportExcel = () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Records', description: 'No draft salary records to export.' });
      return;
    }
    const periodText = `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
    exportSalariesToExcel(userSalaries, employees, employeeGroups, {
      title: 'Draft Salary Register',
      filename: `Draft_Salaries_${year}_M${startMonth}_to_M${endMonth}`,
      periodText,
      branchName: currentUserProfile?.branchName || currentUserProfile?.displayName || 'Branch Desk',
      statusType: 'Draft',
    });
    toast({ title: 'Excel Exported', description: 'Draft salary spreadsheet downloaded successfully.' });
  };

  const handleExportPdf = () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Records', description: 'No draft salary records to export.' });
      return;
    }
    const periodText = `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
    exportSalariesToPdf(userSalaries, employees, employeeGroups, {
      title: 'Preliminary Salary Bill (Draft Estimate)',
      filename: `Draft_Salaries_${year}_M${startMonth}_to_M${endMonth}`,
      periodText,
      branchName: currentUserProfile?.branchName || currentUserProfile?.displayName || 'Branch Desk',
      statusType: 'Draft',
      pdfSettings: currentUserProfile?.salaryPdfSettings,
    });
    toast({ title: 'PDF Exported', description: 'Draft salary PDF bill downloaded successfully.' });
  };

  const handleAction = async (salaryId: string, action: string, reason?: string) => {
    try {
        if (action === 'override') {
            setOverrideSalaryId(salaryId);
            return;
        } else if (action === 'edit' && onEdit) {
            onEdit(salaryId);
        } else if (action === 'submit') {
            await updateSalaryStatus(salaryId, 'submitted');
            toast({ title: 'Submitted', description: 'Salary has been sent for audit.' });
        } else if (action === 'delete') {
            await deleteSalary(salaryId);
            toast({ title: 'Success', description: 'Salary record deleted.'});
        }
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message || 'Action failed.' });
    }
  };
  
  const selectedGroup = React.useMemo(() => employeeGroups.find(g => g.id === groupFilter), [employeeGroups, groupFilter]);

  const actions = ['override', 'edit', 'submit', 'delete'];

  const salaryToOverride = React.useMemo(() => {
    if (!overrideSalaryId) return null;
    return (salaries || []).find(s => s.id === overrideSalaryId) || null;
  }, [overrideSalaryId, salaries]);

  const employeeToOverride = React.useMemo(() => {
    if (!salaryToOverride) return null;
    return (employees || []).find(e => e.id === salaryToOverride.employeeId) || null;
  }, [salaryToOverride, employees]);

  const handleSubmitAllForApproval = async () => {
    try {
      if (!userSalaries.length) return;
      await submitAllDraftsForApproval();
      toast({ title: 'Submitted to Admin', description: 'All draft salaries have been submitted to administrator for approval.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Submission failed.' });
    }
  };

  const handleMoveAllToAudit = async () => {
    try {
      if (!userSalaries.length) return;
      const month = userSalaries[0].month;
      const year = userSalaries[0].year;
      const totalRecords = userSalaries.length;
      const totalNetSalary = userSalaries.reduce((sum, s) => sum + (s.netSalary || 0), 0);

      await updateAllDraftsToReview();
      toast({ title: 'Submitted', description: 'All drafts sent for audit.' });

      const branchManager = allUsers.find(u => u.role === 'branch' && u.branchId === currentUserProfile?.branchId);
      if (branchManager?.email) {
        dispatchSalaryStatusUpdateEmailAction({
          recipientEmail: branchManager.email,
          month,
          year,
          totalRecords,
          totalNetSalary,
          branchName: currentUserProfile?.branchName,
          statusText: 'Submitted for Audit Review',
          actionRequired: 'Please review and authorize the salary batch from the Salary Desk.',
          senderName: currentUserProfile?.displayName || 'HR Officer',
          recipientName: branchManager.displayName || 'Branch Manager',
        }).catch(err => console.error("Email dispatch failed:", err));
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Action failed.' });
    }
  };

  const handleExportDraftPdf = async () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Drafts', description: 'No draft salary records match your current filters.' });
      return;
    }
    setIsGeneratingPdf(true);
    try {
      const currentLayout = getSalaryPdfLayoutSettings();
      const densityScale = getSalaryPdfDensityScale(currentLayout.density);
      const userPdfSettings = currentUserProfile?.salaryPdfSettings;
      const effectiveFontSize = userPdfSettings?.fontSize || (8 * densityScale);
      const effectiveCellPadding = userPdfSettings?.cellPadding !== undefined ? userPdfSettings.cellPadding : (3 * densityScale);
      const effectiveLineWidth = userPdfSettings?.lineWidth !== undefined ? userPdfSettings.lineWidth : 0.1;
      const isHeaderBold = userPdfSettings?.isHeaderBold !== false;
      const isAllTextBold = userPdfSettings?.isAllTextBold !== undefined ? userPdfSettings.isAllTextBold : true;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: currentLayout.pageSize });
      const pageWidth = doc.internal.pageSize.getWidth();
      const reportPeriod = `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;

      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text((currentUserProfile?.displayName || currentUserProfile?.branchName || 'S.G.P.C. INSTITUTION').toUpperCase(), pageWidth / 2, 28, { align: 'center' });
      
      doc.setFontSize(11);
      doc.setTextColor(180, 83, 9);
      doc.text('PRELIMINARY DRAFT SALARY BILL (UNSUBMITTED / DRAFT ESTIMATE)', pageWidth / 2, 43, { align: 'center' });
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`BRANCH WORKING ESTIMATE  |  PERIOD: ${reportPeriod}  |  STATUS: [DRAFT PREVIEW WITH QR VERIFICATION]`, pageWidth / 2, 55, { align: 'center' });
      doc.setTextColor(0, 0, 0);

      const headCol1: any[] = [
        { content: 'EMPLOYEE DETAILS', colSpan: 3, styles: { halign: 'center', fillColor: [220, 220, 220] } },
        { content: 'SALARY MATRIX', colSpan: 3, styles: { halign: 'center', fillColor: [240, 240, 240] } },
        { content: 'EMPLOYER SHARE', colSpan: 2, styles: { halign: 'center', fillColor: [220, 220, 220] } },
        { content: 'GROSS', colSpan: 1, styles: { halign: 'center', fillColor: [240, 240, 240] } },
        { content: 'DEDUCTIONS', colSpan: 3, styles: { halign: 'center', fillColor: [220, 220, 220] } },
        { content: 'TOTAL DED', colSpan: 1, styles: { halign: 'center', fillColor: [240, 240, 240] } },
        { content: 'NET PAY', colSpan: 1, styles: { halign: 'center', fillColor: [220, 220, 220] } }
      ];

      const hasTds = userSalaries.some(s => 
        (Number(s.tdsDeduction) > 0) || 
        s.deductions?.some(d => d.name.toLowerCase().includes('tds') && d.isApplicable !== false && Number(d.value) > 0)
      );

      const headCol2: string[] = [
        'SR.', 'NAME', 'DESIG', 'BASIC', 'DAYS', 'PRORATED', 'EPF', 'ESI', 'GROSS', 'EPF', 'ESI', hasTds ? 'TDS / OTHER' : 'OTHER DED.', 'TOTAL DED', 'NET PAY'
      ];

      const head = [headCol1, headCol2];

      let totalBase = 0;
      let totalDays = 0;
      let totalPro = 0;
      let totalEmployerEpf = 0;
      let totalEmployerEsi = 0;
      let totalGross = 0;
      let totalEmpEpf = 0;
      let totalEmpEsi = 0;
      let totalOtherDed = 0;
      let totalDeductions = 0;
      let totalNet = 0;

      const body: any[] = userSalaries.map((s, idx) => {
        const emp = getEmployee(s.employeeId);
        const baseAmount = Math.round(Number(s.baseAmount || s.basicSalary) || 0);
        const payableDays = s.payableDays || s.totalDays || 0;
        const prorated = Math.round(Number(s.basicSalary) || 0);
        const empEpf = Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'epf')?.value || 0);
        const empEsi = Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'esi')?.value || 0);
        const itemizedTds = s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value;
        const tds = itemizedTds !== undefined
          ? Math.round(itemizedTds)
          : (s.fleetBreakdown && s.fleetBreakdown.length > 0
              ? s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0)
              : (Number(s.tdsDeduction) > 0 && s.tdsDeduction !== s.totalDeductions ? Math.round(Number(s.tdsDeduction)) : 0));
        const advance = Math.round(Number(s.advanceDeduction || s.advance) || 0);
        const otherNonEpfEsi = (s.deductions || [])
          .filter(d => !['epf', 'esi'].includes(d.name.toLowerCase()) && !d.name.toLowerCase().includes('tds'))
          .reduce((acc, d) => acc + (d.value || 0), 0);
        const advanceOrTds = Math.round(tds + advance + otherNonEpfEsi);
        const employerEpf = Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer epf')?.value || 0);
        const employerEsi = Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer esi')?.value || 0);
        const gross = Math.round(Number(s.grossSalary) || 0);
        const totalDed = Math.round(empEpf + empEsi + advanceOrTds);
        const net = Math.round(Number(s.netSalary) || (gross - totalDed));

        totalBase += baseAmount;
        totalDays += payableDays;
        totalPro += prorated;
        totalEmployerEpf += employerEpf;
        totalEmployerEsi += employerEsi;
        totalGross += gross;
        totalEmpEpf += empEpf;
        totalEmpEsi += empEsi;
        totalOtherDed += advanceOrTds;
        totalDeductions += totalDed;
        totalNet += net;

        return [
          emp?.srNo || (idx + 1),
          (emp?.name || 'Staff').toUpperCase(),
          (emp?.designation || 'Staff').toUpperCase(),
          baseAmount,
          payableDays,
          prorated,
          employerEpf,
          employerEsi,
          gross,
          empEpf,
          empEsi,
          advanceOrTds,
          totalDed,
          net
        ];
      });

      const totalRow: any[] = [
        { content: 'TOTAL', colSpan: 3, styles: { fontStyle: 'bold', halign: 'left' } },
        totalBase,
        '',
        totalPro,
        totalEmployerEpf,
        totalEmployerEsi,
        totalGross,
        totalEmpEpf,
        totalEmpEsi,
        totalOtherDed,
        totalDeductions,
        totalNet
      ];
      body.push(totalRow);

      (doc as any).autoTable({
        head,
        body,
        startY: 65,
        theme: 'grid',
        styles: {
          fontSize: effectiveFontSize,
          cellPadding: effectiveCellPadding,
          lineWidth: effectiveLineWidth,
          lineColor: [0, 0, 0],
          textColor: [0, 0, 0],
          fontStyle: isAllTextBold ? 'bold' : 'normal',
          minCellHeight: userPdfSettings?.minCellHeight || 0,
        },
        headStyles: {
          fontStyle: isHeaderBold ? 'bold' : 'normal',
          halign: 'center',
          textColor: [0, 0, 0],
        },
      });

      await generateSecurePdf(
        db,
        doc,
        `Draft Salary Bill - ${reportPeriod}`,
        currentUserProfile?.uid || currentUser?.uid || 'authorized-user',
        currentUserProfile?.branchId || currentUserProfile?.email || 'central',
        {
          creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Accounts Officer',
          creatorEmail: currentUserProfile?.email || currentUser?.email || '',
          branchName: currentUserProfile?.displayName || currentUserProfile?.branchName || 'SGPC Institutional Branch',
          institutionName: (currentUserProfile?.displayName || currentUserProfile?.branchName || 'S.G.P.C. INSTITUTION').toUpperCase(),
          approvalStatus: 'Draft',
          isApproved: false,
          signatoryAuthority: 'Branch Preparation Desk (Draft Only)',
          approvalRemarks: 'Preliminary draft bill for branch audit preview with official verification QR code. Not authorized for final disbursal.'
        }
      );

      const dataUri = doc.output('datauristring');
      const filename = `Draft_Salary_Bill_${format(new Date(year, startMonth - 1, 1), 'MMM_yyyy')}.pdf`;
      setPdfPreviewUrl(dataUri);
      setPdfPreviewTitle('Preliminary Draft Salary Bill (Verified with QR Code)');
      setPdfPreviewFilename(filename);
      toast({
        title: 'Draft Salary Bill PDF Generated',
        description: 'Document generated with encrypted verification QR code and opened in preview.'
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'PDF Generation Failed', description: e.message || 'Error occurred while creating PDF.' });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePreviewAttendanceBillPdf = async () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Drafts', description: 'No draft salary records match your current filters.' });
      return;
    }
    setIsGeneratingPdf(true);
    try {
      const currentLayout = getSalaryPdfLayoutSettings();
      const densityScale = getSalaryPdfDensityScale(currentLayout.density);
      const userPdfSettings = currentUserProfile?.salaryPdfSettings;
      const effectiveFontSize = userPdfSettings?.fontSize || (8 * densityScale);
      const effectiveCellPadding = userPdfSettings?.cellPadding !== undefined ? userPdfSettings.cellPadding : (3 * densityScale);
      const effectiveLineWidth = userPdfSettings?.lineWidth !== undefined ? userPdfSettings.lineWidth : 0.1;
      const isHeaderBold = userPdfSettings?.isHeaderBold !== false;
      const isAllTextBold = userPdfSettings?.isAllTextBold !== undefined ? userPdfSettings.isAllTextBold : true;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: currentLayout.pageSize });
      const pageWidth = doc.internal.pageSize.getWidth();
      const reportPeriod = `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
      const branchName = (currentUserProfile?.displayName || currentUserProfile?.branchName || 'S.G.P.C. INSTITUTION').toUpperCase();

      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(branchName, pageWidth / 2, 28, { align: 'center' });

      doc.setFontSize(11);
      doc.setTextColor(15, 118, 110);
      doc.text('MONTHLY ATTENDANCE BILL & MUSTER AUDIT REGISTER (DRAFT PREVIEW)', pageWidth / 2, 43, { align: 'center' });
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`OFFICIAL ATTENDANCE MATRIX  |  PERIOD: ${reportPeriod}  |  STATUS: [DRAFT ATTENDANCE REVIEW]`, pageWidth / 2, 55, { align: 'center' });
      doc.setTextColor(0, 0, 0);

      const head = [
        [{ content: 'STAFF IDENTITY & DETAILS', colSpan: 4, styles: { halign: 'center', fillColor: [220, 220, 220], fontStyle: 'bold' } }, { content: 'ATTENDANCE AUDIT LOG', colSpan: 7, styles: { halign: 'center', fillColor: [240, 240, 240], fontStyle: 'bold' } }],
        ['SR.', 'STAFF NAME', 'DESIGNATION', 'SERVICE / CONTRACT', 'DAYS', 'PRESENT', 'CL', 'ML', 'LWP', 'BREAK', 'PAYABLE DAYS']
      ];

      const body: any[] = userSalaries.map((s, idx) => {
        const emp = employees.find(e => e.id === s.employeeId);
        const totalDaysVal = Number(s.totalDays) || getDaysInMonth(new Date(s.year, s.month - 1));
        const clVal = Number(s.cl || 0);
        const mlVal = Number(s.ml || 0);
        const lwpVal = Number(s.lwp || 0);
        const brVal = Number(s.breakDays || 0);
        const presentDays = totalDaysVal - (clVal + mlVal + lwpVal + brVal);
        const payableDaysVal = Number(s.payableDays) || Math.max(0, totalDaysVal - lwpVal - brVal);

        return [
          emp?.srNo || (idx + 1),
          (emp?.name || 'Staff').toUpperCase(),
          (emp?.designation || 'Staff').toUpperCase(),
          (emp?.contractType || 'Regular').toUpperCase(),
          totalDaysVal,
          presentDays,
          clVal,
          mlVal,
          lwpVal,
          brVal,
          payableDaysVal
        ];
      });

      const totalDaysSum = body.reduce((sum, r) => sum + (Number(r[4]) || 0), 0);
      const totalPresentSum = body.reduce((sum, r) => sum + (Number(r[5]) || 0), 0);
      const totalClSum = body.reduce((sum, r) => sum + (Number(r[6]) || 0), 0);
      const totalMlSum = body.reduce((sum, r) => sum + (Number(r[7]) || 0), 0);
      const totalLwpSum = body.reduce((sum, r) => sum + (Number(r[8]) || 0), 0);
      const totalBreakSum = body.reduce((sum, r) => sum + (Number(r[9]) || 0), 0);
      const totalPayableSum = body.reduce((sum, r) => sum + (Number(r[10]) || 0), 0);

      body.push([
        { content: 'TOTAL', colSpan: 4, styles: { fontStyle: 'bold', halign: 'left' } },
        totalDaysSum,
        totalPresentSum,
        totalClSum,
        totalMlSum,
        totalLwpSum,
        totalBreakSum,
        totalPayableSum
      ]);

      (doc as any).autoTable({
        head,
        body,
        startY: 65,
        theme: 'grid',
        styles: {
          fontSize: effectiveFontSize,
          cellPadding: effectiveCellPadding,
          lineWidth: effectiveLineWidth,
          lineColor: [0, 0, 0],
          textColor: [0, 0, 0],
          fontStyle: isAllTextBold ? 'bold' : 'normal',
          halign: 'center',
          valign: 'middle',
          minCellHeight: userPdfSettings?.minCellHeight || 0,
        },
        headStyles: {
          fontStyle: isHeaderBold ? 'bold' : 'normal',
          halign: 'center',
          textColor: [0, 0, 0],
        },
        columnStyles: {
          1: { halign: 'left' },
          2: { halign: 'left' },
          3: { halign: 'left' }
        }
      });

      await generateSecurePdf(
        db,
        doc,
        `Draft Attendance Register - ${reportPeriod}`,
        currentUserProfile?.uid || currentUser?.uid || 'authorized-user',
        currentUserProfile?.branchId || currentUserProfile?.email || 'central',
        {
          creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Accounts Officer',
          creatorEmail: currentUserProfile?.email || currentUser?.email || '',
          branchName: currentUserProfile?.displayName || currentUserProfile?.branchName || 'SGPC Institutional Branch',
          institutionName: (currentUserProfile?.displayName || currentUserProfile?.branchName || 'S.G.P.C. INSTITUTION').toUpperCase(),
          approvalStatus: 'Draft',
          isApproved: false,
          signatoryAuthority: 'Institutional Attendance Desk',
          approvalRemarks: 'Draft Monthly Attendance Bill verified with encrypted audit QR code.'
        }
      );

      const dataUri = doc.output('datauristring');
      const filename = `Draft_Attendance_Bill_${year}_M${startMonth}.pdf`;
      setPdfPreviewUrl(dataUri);
      setPdfPreviewTitle('Draft Monthly Attendance Bill (Live PDF Preview)');
      setPdfPreviewFilename(filename);
      toast({
        title: 'Draft Attendance Bill Generated',
        description: 'Document generated with encrypted audit QR code and opened in live preview.',
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'PDF Generation Failed', description: e.message || 'Error occurred while creating Attendance Bill.' });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSavePdfLayout = () => {
    try {
      saveSalaryPdfLayoutSettings(pdfLayoutSettings);
      setPdfLayoutSettings(getSalaryPdfLayoutSettings());
      setPdfLayoutDialogOpen(false);
      toast({
        title: 'PDF Layout Saved',
        description: 'These preferences apply to draft, submitted, and approved salary-register PDFs in this browser.',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could Not Save PDF Layout',
        description: error instanceof Error ? error.message : 'Browser storage is unavailable.',
      });
    }
  };

  const handleExportDraftsExcel = () => {
    if (!userSalaries.length) {
      toast({ variant: 'destructive', title: 'No Drafts', description: 'No draft records available to export.' });
      return;
    }
    setIsExportingExcel(true);
    try {
      const headers = [
        'SR.', 'STAFF NAME', 'DESIGNATION', 'DEPARTMENT / GROUP', 'MONTH', 'YEAR', 
        'PAYABLE DAYS', 'BASIC SALARY', 'EMPLOYER EPF', 'EMPLOYER ESI', 'GROSS SALARY', 
        'EMPLOYEE EPF', 'EMPLOYEE ESI', 'TDS', 'ADVANCE RECOVERY', 'TOTAL DEDUCTIONS', 
        'NET SALARY', 'STATUS'
      ];

      const rows: any[] = [];
      userSalaries.forEach((s, idx) => {
        const emp = getEmployee(s.employeeId);
        const group = employeeGroups.find(g => g.id === emp?.groupId)?.name || 'Unassigned';
        const empEpf = Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'epf')?.value || 0);
        const empEsi = Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'esi')?.value || 0);
        const itemizedTds = s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value;
        const tds = itemizedTds !== undefined
          ? Math.round(itemizedTds)
          : (s.fleetBreakdown && s.fleetBreakdown.length > 0
              ? s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0)
              : (Number(s.tdsDeduction) > 0 && s.tdsDeduction !== s.totalDeductions ? Math.round(Number(s.tdsDeduction)) : 0));
        const advance = Math.round(Number(s.advanceDeduction || s.advance) || 0);
        const employerEpf = Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer epf')?.value || 0);
        const employerEsi = Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer esi')?.value || 0);

        rows.push([
          emp?.srNo || (idx + 1),
          emp?.name || 'Staff',
          emp?.designation || 'Staff',
          group,
          format(new Date(2000, s.month - 1, 1), 'MMMM'),
          s.year,
          s.payableDays || s.totalDays || 0,
          Math.round(Number(s.basicSalary) || 0),
          employerEpf,
          employerEsi,
          Math.round(Number(s.grossSalary) || 0),
          empEpf,
          empEsi,
          tds,
          advance,
          Math.round(Number(s.totalDeductions) || 0),
          Math.round(Number(s.netSalary) || 0),
          s.status?.toUpperCase() || 'DRAFT'
        ]);
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

      ws['!cols'] = [
        { wch: 6 }, { wch: 24 }, { wch: 20 }, { wch: 18 }, { wch: 12 }, { wch: 8 },
        { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
        { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 },
        { wch: 14 }, { wch: 12 }
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Draft Salaries');
      XLSX.writeFile(wb, `Draft_Salaries_${format(new Date(year, startMonth - 1, 1), 'MMM_yyyy')}.xlsx`);

      toast({
        title: 'Draft Excel Exported',
        description: `Exported ${userSalaries.length} draft salary records successfully.`
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: e.message || 'Could not export Excel file.' });
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
      <CardHeader className="bg-primary/5 border-b py-8 text-slate-900">
          <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 text-slate-900'>
              <div>
                  <CardTitle className="text-2xl font-black tracking-tight text-slate-900">Draft Workspace</CardTitle>
                  <CardDescription className="font-medium text-sm text-slate-600">
                    Finalize branch payroll logs before institutional submission.
                  </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPdfLayoutSettings(getSalaryPdfLayoutSettings());
                    setPdfLayoutDialogOpen(true);
                  }}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-slate-300 text-slate-800 bg-white shadow-xs hover:bg-slate-50 transition-all"
                >
                  <Settings2 className="h-4 w-4 text-slate-600" />
                  PDF Formatting & Live Preview
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handlePreviewAttendanceBillPdf}
                  disabled={isGeneratingPdf || userSalaries.length === 0}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100 shadow-xs active:scale-95 transition-all"
                >
                  {isGeneratingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4 text-teal-600" />}
                  Attendance Bill (Live PDF)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExportDraftPdf}
                  disabled={isGeneratingPdf || userSalaries.length === 0}
                  className="h-10 rounded-2xl font-black text-xs gap-1.5 bg-gradient-to-r from-amber-600 via-rose-600 to-slate-900 hover:from-amber-700 hover:to-rose-700 text-white shadow-md active:scale-95 transition-all"
                >
                  {isGeneratingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4 text-amber-300" />}
                  Consolidated Salary Bill (Draft QR)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExportExcel}
                  disabled={userSalaries.length === 0}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-emerald-600/30 text-emerald-800 bg-white hover:bg-emerald-50 shadow-xs active:scale-95 transition-all"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Excel (.xlsx)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStatutoryDialogOpen(true)}
                  className="h-10 rounded-2xl font-black text-xs gap-1.5 bg-gradient-to-r from-purple-700 via-indigo-700 to-slate-900 hover:from-purple-800 hover:to-indigo-800 text-white shadow-md active:scale-95 transition-all"
                >
                  <Landmark className="h-4 w-4 text-amber-300" />
                  Pay ESI, EPF & TDS
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSpreadsheetOpen(true)}
                  className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs active:scale-95 transition-all"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Formula Spreadsheet
                </Button>
                {selectedGroup && <GroupEvidenceHub group={selectedGroup} />}
                <ImportSalaryDialog
                  onImportSuccess={(importedMonth, importedYear) => {
                    setStartMonth(importedMonth);
                    setEndMonth(importedMonth);
                    setYear(importedYear);
                  }}
                />
              </div>
          </div>
           <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-6 pt-8 text-slate-900">
                <div className="grid gap-2 lg:col-span-2 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Period Range</Label>
                    <div className="flex gap-2 text-slate-900">
                        <Select value={String(startMonth)} onValueChange={v => setStartMonth(Number(v))}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                {Array.from({length:12}, (_,i)=>i+1).map(m=>(<SelectItem key={m} value={String(m)} className="font-bold">{format(new Date(2000,m-1,1), 'MMMM')}</SelectItem>))}
                            </SelectContent>
                        </Select>
                        <Select value={String(endMonth)} onValueChange={v => setEndMonth(Number(v))}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                {Array.from({length:12}, (_,i)=>i+1).map(m=>(<SelectItem key={m} value={String(m)} className="font-bold" disabled={m < startMonth}>{format(new Date(2000,m-1,1), 'MMMM')}</SelectItem>))}
                            </SelectContent>
                        </Select>
                        <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold w-24 text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">{[2024, 2025, 2026].map(y=><SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="grid gap-2 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Staff Precision</Label>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner justify-between px-4 text-slate-900">
                                {selectedEmployeeIds.length === 0 ? "All Staff" : `${selectedEmployeeIds.length} Selected`}
                                <ChevronRight className="h-4 w-4 opacity-50 ml-2" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-72 rounded-2xl shadow-2xl text-slate-900" align="start">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase">Institutional Registry</DropdownMenuLabel>
                            <div className="p-2 flex gap-1">
                                <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds(employees.map(e => e.id))}>Select All</Button>
                                <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds([])}>Clear</Button>
                            </div>
                            <DropdownMenuSeparator />
                            <ScrollArea className="h-64 text-slate-900">
                                {employees.map(e => (
                                    <DropdownMenuCheckboxItem 
                                        key={e.id} 
                                        checked={selectedEmployeeIds.includes(e.id)} 
                                        onCheckedChange={checked => checked ? setSelectedEmployeeIds(p => [...p, e.id]) : setSelectedEmployeeIds(p => p.filter(id => id !== e.id))}
                                        className="font-bold text-xs text-slate-900"
                                    >
                                        {e.srNo}. {e.name}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </ScrollArea>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <div className="grid gap-2 text-slate-900"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Department</Label><Select onValueChange={setGroupFilter} value={groupFilter}><SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900"><SelectValue placeholder="Select Group" /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl text-slate-900"><SelectItem value="all" className="font-bold">Institutional (All)</SelectItem>{employeeGroups.sort((a,b)=>(a.srNo||999)-(b.srNo||999)).map(g => (<SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>))}</SelectContent></Select></div>
                <div className="grid gap-2 text-slate-900"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Precision Search</Label><div className="relative text-slate-900"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Find by name..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900" /></div></div>
           </div>
      </CardHeader>
      <CardContent className="p-0">
        <Accordion type="multiple" defaultValue={['drafts']} className="w-full text-slate-900">
            <AccordionItem value="drafts" className="border-none text-slate-900">
                <div className="flex items-center group text-slate-900">
                    <AccordionTrigger className="flex-1 px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900">
                        <div className='flex items-center gap-3 text-slate-900'>
                            <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-lg"><FileText className="h-5 w-5" /></div>
                            <div className="text-left"><h3 className='text-xl font-black tracking-tight text-slate-900'>Active Drafts & Review Items</h3><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Unsubmitted logs for sorting and validation</p></div>
                            <Badge variant="outline" className="ml-4 font-black h-6 border-slate-200 text-slate-900">{userSalaries.length}</Badge>
                        </div>
                    </AccordionTrigger>
                    {userSalaries.length > 0 && (
                        <div className='flex items-center gap-2 mr-8 text-slate-900'>
                            <Button size="sm" variant="outline" onClick={handleMoveAllToAudit} className="h-10 rounded-2xl font-black text-[10px] uppercase gap-2 border-primary/20 text-primary hover:bg-primary/5">
                                <Send className='h-3.5 w-3.5' /> Move All to Audit
                            </Button>
                            <Button size="sm" onClick={handleSubmitAllForApproval} className="h-10 rounded-2xl font-black text-[10px] uppercase gap-2 bg-primary text-white shadow-md hover:bg-primary/90">
                                <Send className='h-3.5 w-3.5' /> Submit All to Admin
                            </Button>
                             <AlertDialog>
                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-10 w-10 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-5 w-5" /></Button></AlertDialogTrigger>
                                <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="text-xl font-black">Destroy All Drafts?</AlertDialogTitle>
                                        <AlertDialogDescription className="font-medium text-sm">Permanently delete every local draft record.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-2xl font-bold h-12">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => deleteAllDraftSalaries(currentUserProfile?.branchId || currentUser!.uid)} className="rounded-2xl font-black bg-destructive text-white h-12 px-8 shadow-lg">Confirm Destruction</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                    )}
                </div>
                <AccordionContent className="p-8 text-slate-900">
                    <SalaryTable 
                        salaries={userSalaries} 
                        allSalaries={salaries} 
                        getEmployee={getEmployee} 
                        onAction={handleAction as any}
                        actions={actions as any}
                        showCreatedBy={false} 
                        getUserName={getUserName}
                        onRowClick={onRowClick}
                        selectedRowId={selectedRowId}
                    />
                </AccordionContent>
            </AccordionItem>
        </Accordion>
      </CardContent>

      <DraftSalaryOverrideDialog
        open={overrideSalaryId !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOverrideSalaryId(null);
        }}
        salary={salaryToOverride}
        employee={employeeToOverride}
      />

      <StatutoryPaymentDialog
        open={statutoryDialogOpen}
        onOpenChange={setStatutoryDialogOpen}
        salaries={userSalaries}
        month={startMonth}
        year={year}
      />

      {spreadsheetOpen && (
        <AttendanceSpreadsheetDialog
          initialMonth={startMonth}
          initialYear={year}
          open={spreadsheetOpen}
          onOpenChange={setSpreadsheetOpen}
        />
      )}

      <SalaryPdfFormattingDialog
        open={pdfLayoutDialogOpen}
        onOpenChange={setPdfLayoutDialogOpen}
      />

      <Dialog open={!!pdfPreviewUrl} onOpenChange={(o) => { if (!o) setPdfPreviewUrl(null); }}>
        <DialogContent className="max-w-7xl w-full h-[92vh] rounded-3xl border-none shadow-2xl p-0 overflow-hidden flex flex-col">
          <DialogHeader className="p-4 border-b bg-white dark:bg-slate-900 shrink-0 flex flex-row items-center justify-between pr-12">
            <div className="flex flex-col text-left space-y-1">
              <DialogTitle className="text-lg font-black flex items-center gap-2 text-slate-900">
                <QrCode className="h-5 w-5 text-amber-600" />
                {pdfPreviewTitle}
              </DialogTitle>
              <DialogDescription className="text-xs font-semibold text-slate-500">
                Includes encrypted verification QR code for institutional audit compliance.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl font-bold text-xs gap-1.5 shadow-sm text-slate-800"
                onClick={() => {
                  if (!pdfPreviewUrl) return;
                  const iframe = document.getElementById('draft-pdf-iframe') as HTMLIFrameElement;
                  iframe?.contentWindow?.print();
                }}
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </Button>
              <Button
                size="sm"
                className="rounded-xl font-bold text-xs gap-1.5 shadow-sm bg-primary text-white"
                onClick={() => {
                  if (!pdfPreviewUrl) return;
                  const a = document.createElement('a');
                  a.href = pdfPreviewUrl;
                  a.download = pdfPreviewFilename;
                  a.click();
                }}
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </Button>
            </div>
          </DialogHeader>
          <div className="w-full h-full flex-1 bg-slate-100 dark:bg-slate-800">
            {pdfPreviewUrl && (
              <iframe
                id="draft-pdf-iframe"
                src={pdfPreviewUrl}
                className="w-full h-full border-0"
                title="Draft Salary Bill PDF Preview"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
