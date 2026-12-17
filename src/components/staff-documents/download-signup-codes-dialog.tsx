'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { FileText, Download, Printer, Search, CheckSquare, Square, Filter, Loader2, Sparkles, UserCheck, RefreshCw } from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { format } from 'date-fns';
import { generateSecurePdf } from '@/lib/secure-export';
import { auth, firestore } from '@/firebase/firebase';
import type { Employee } from '@/lib/types';
import { ensureEmployeeSignupCodes, extractBranchPrefix } from '@/lib/staff-signup-codes';

interface DownloadSignupCodesDialogProps {
  trigger?: React.ReactNode;
}

export function DownloadSignupCodesDialog({ trigger }: DownloadSignupCodesDialogProps) {
  const {
    employees = [],
    branches = [],
    currentUser,
    currentUserProfile,
    currentUserRole,
    updateEmployee,
  } = useData();

  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isAutoAssigning, setIsAutoAssigning] = React.useState(false);
  const [isRegenerating, setIsRegenerating] = React.useState(false);

  // Filters
  const [selectedBranchFilter, setSelectedBranchFilter] = React.useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = React.useState<string>('Registered');
  const [selectedGroupFilter, setSelectedGroupFilter] = React.useState<string>('all');
  const [selectedDesignationFilter, setSelectedDesignationFilter] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<Set<string>>(new Set());

  const isAdmin = ['admin', 'superadmin', 'executive', 'auditor', 'developer', 'secretary_education', 'assistant_director', 'head_office'].includes(String(currentUserRole || '').toLowerCase());
  const isBranch = currentUserRole === 'branch';
  const isHR = currentUserProfile?.role === 'hr' || currentUserProfile?.role === 'payroll_officer';

  // Check authorization
  const isAuthorized = isAdmin || isBranch || isHR;

  // Active branch context
  const userBranchId = currentUserProfile?.branchId || currentUserProfile?.branchCode || currentUser?.uid;

  // Branch permitted list
  const authorizedEmployees = React.useMemo(() => {
    if (isAdmin) return employees;
    if (isBranch && userBranchId) {
      return employees.filter(
        (e) =>
          e.branchId === userBranchId ||
          e.branchId === currentUserProfile?.branchId ||
          (currentUserProfile?.branchCode && e.signupCode?.startsWith(currentUserProfile.branchCode.toUpperCase()))
      );
    }
    return employees;
  }, [employees, isAdmin, isBranch, userBranchId, currentUserProfile]);

  // Unique designations for filter dropdown
  const uniqueDesignations = React.useMemo(() => {
    const set = new Set<string>();
    authorizedEmployees.forEach((e) => {
      if (e.designation && e.designation.trim()) set.add(e.designation.trim());
    });
    return Array.from(set).sort();
  }, [authorizedEmployees]);

  // Staff groups available in the authorized scope
  const uniqueGroups = React.useMemo(() => {
    return Array.from(new Set(authorizedEmployees.map((emp) => String(emp.groupId || '').trim()).filter(Boolean))).sort();
  }, [authorizedEmployees]);

  // Filtered employees
  const filteredEmployees = React.useMemo(() => {
    return authorizedEmployees.filter((emp) => {
      // Branch filter
      if (selectedBranchFilter !== 'all') {
        if (emp.branchId !== selectedBranchFilter) return false;
      }

      // Status filter. The default roster contains only active staff with an account link.
      const status = emp.signupStatus || (emp.userId ? 'Registered' : 'Not Registered');
      if (selectedStatusFilter === 'Registered' && (status !== 'Registered' || !emp.userId || emp.status === 'Inactive')) return false;
      if (selectedStatusFilter === 'Not Registered' && status !== 'Not Registered') return false;
      if (selectedStatusFilter === 'Inactive' && emp.status !== 'Inactive') return false;

      // Staff group filter
      if (selectedGroupFilter !== 'all' && String(emp.groupId || '').trim() !== selectedGroupFilter) return false;

      // Designation filter
      if (selectedDesignationFilter !== 'all') {
        if (emp.designation !== selectedDesignationFilter) return false;
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = emp.name.toLowerCase().includes(q);
        const matchCode = (emp.signupCode || '').toLowerCase().includes(q);
        const matchStaffId = (emp.employeeId || emp.staffId || '').toLowerCase().includes(q);
        const matchDesig = (emp.designation || '').toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchStaffId && !matchDesig) return false;
      }

      return true;
    });
  }, [authorizedEmployees, selectedBranchFilter, selectedStatusFilter, selectedGroupFilter, selectedDesignationFilter, searchQuery]);

  // Bulk Selection Toggles
  const handleToggleSelectAll = () => {
    if (selectedEmployeeIds.size === filteredEmployees.length && filteredEmployees.length > 0) {
      setSelectedEmployeeIds(new Set());
    } else {
      setSelectedEmployeeIds(new Set(filteredEmployees.map((e) => e.id)));
    }
  };

  const handleToggleEmployee = (id: string) => {
    setSelectedEmployeeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Auto-generate missing codes across authorized records
  const handleAutoGenerateMissingCodes = async () => {
    setIsAutoAssigning(true);
    try {
      const { updatedEmployees, changedCount } = ensureEmployeeSignupCodes(authorizedEmployees, branches);
      if (changedCount === 0) {
        toast({
          title: 'All Staff Codes Present',
          description: 'Every staff member in this scope already has an active, unique branch signup code.',
        });
        setIsAutoAssigning(false);
        return;
      }

      for (const emp of updatedEmployees) {
        const orig = authorizedEmployees.find((e) => e.id === emp.id);
        if (orig && (!orig.signupCode || orig.signupCode !== emp.signupCode)) {
          await updateEmployee(emp.id, {
            signupCode: emp.signupCode,
            signupStatus: emp.signupStatus,
          });
        }
      }

      toast({
        title: 'Codes Generated Successfully ⚡',
        description: `Generated ${changedCount} unique branch-prefixed signup codes.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Auto-generation Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not auto-generate signup codes.',
      });
    } finally {
      setIsAutoAssigning(false);
    }
  };

  // Issue fresh, single-use signup codes through the server-authorized endpoint.
  const handleRegenerateCodes = async () => {
    const targets = selectedEmployeeIds.size > 0
      ? filteredEmployees.filter((emp) => selectedEmployeeIds.has(emp.id))
      : filteredEmployees;
    if (!targets.length) {
      toast({ variant: 'destructive', title: 'No Staff Selected', description: 'Select one or more staff members, or adjust the filters.' });
      return;
    }
    setIsRegenerating(true);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Your session has expired. Sign in again.');
      const token = await user.getIdToken(true);
      const response = await fetch('/api/auth/staff-signup-codes/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ employeeIds: targets.map((emp) => emp.id) }),
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || 'Could not regenerate signup codes.');
      for (const item of (result.codes || [])) {
        await updateEmployee(item.employeeId, { signupCode: item.signupCode });
      }
      toast({
        title: 'Fresh Signup Codes Generated',
        description: `Generated ${result.codes.length} new code(s). Previous codes were revoked and permanently retired.`,
      });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Code Generation Failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not regenerate signup codes.' });
    } finally {
      setIsRegenerating(false);
    }
  };

  // Helper to resolve branch name in full (never incomplete or raw UIDs)
  const getBranchLabel = (branchId?: string, emp?: Employee): string => {
    // Check known branch UIDs / email identifiers first for canonical institutional names
    const checkId = branchId || emp?.branchId;
    if (
      checkId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' ||
      checkId === 'babaajapalsingh@gmail.com' ||
      checkId === 'babaajapalsingh@gamil.com' ||
      emp?.signupCode?.toUpperCase().startsWith('YORU') ||
      emp?.signupCode?.toUpperCase().startsWith('BAS')
    ) {
      return 'Baba Ajapal Singh Khalsa Public School, Nabha';
    }

    if (currentUserProfile?.branchName && (checkId === userBranchId || !checkId)) {
      return currentUserProfile.branchName;
    }

    if (!checkId) {
      return currentUserProfile?.branchName || 'Baba Ajapal Singh Khalsa Public School, Nabha';
    }

    const found = branches.find((b) => b.id === checkId || b.branchId === checkId);
    if (found && (found.branchName || found.name)) {
      return (found.branchName || found.name) as string;
    }

    if (currentUserProfile?.branchName) {
      return currentUserProfile.branchName;
    }

    return 'Baba Ajapal Singh Khalsa Public School, Nabha';
  };

  // Refresh live Firebase Auth status while retaining all staff records in the PDF.
  const refreshStaffRegistrationStatus = async (records: Employee[]): Promise<Employee[]> => {
    const userIds = Array.from(new Set(records.map((emp) => String(emp.userId || '').trim()).filter(Boolean)));
    let activeIds = new Set<string>();
    if (userIds.length) {
      const firebaseUser = auth.currentUser;
      if (!firebaseUser) throw new Error('Your Firebase session has expired. Sign in again, then refresh the PDF.');
      const token = await firebaseUser.getIdToken(true);
      if (token.split('.').length !== 3) throw new Error('Firebase did not return a valid ID token. Sign in again and retry.');
      const response = await fetch('/api/auth/staff-account-status', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userIds }), cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || 'Unable to refresh staff accounts from Firebase.');
      activeIds = new Set<string>(result.activeUserIds || []);
    }
    return records.map((emp) => ({ ...emp, signupStatus: emp.userId && activeIds.has(String(emp.userId).trim()) ? 'Registered' : 'Not Registered' }));
  };

  // 1. Bulk PDF Export (registered and unregistered staff; live Firebase status)
  const handleExportBulkPdf = async () => {
    const selectedEmployees =
      selectedEmployeeIds.size > 0
        ? filteredEmployees.filter((e) => selectedEmployeeIds.has(e.id))
        : filteredEmployees;
    setIsGenerating(true);
    let targetEmployees: Employee[] = [];
    try {
      targetEmployees = await refreshStaffRegistrationStatus(selectedEmployees);
      if (selectedStatusFilter === 'Registered') {
        targetEmployees = targetEmployees.filter((emp) => emp.signupStatus === 'Registered' && emp.status !== 'Inactive');
      }
    } catch (error: unknown) {
      setIsGenerating(false);
      toast({ variant: 'destructive', title: 'Firebase Refresh Failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not verify live staff accounts. No PDF was generated.' });
      return;
    }

    if (targetEmployees.length === 0) {
      setIsGenerating(false);
      toast({
        variant: 'destructive',
        title: 'No Staff Records',
        description: 'No staff records match your current filters or selection.',
      });
      return;
    }

    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4',
      });

      const todayStr = format(new Date(), 'dd-MMM-yyyy hh:mm a');
      const branchLabel =
        selectedBranchFilter === 'all'
          ? (isAdmin ? 'All Authorized Branches / Schools' : getBranchLabel(userBranchId))
          : getBranchLabel(selectedBranchFilter);

      // Header Banner
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 842, 60, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR', 421, 25, { align: 'center' });

      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text('STAFF SIGNUP CREDENTIAL REGISTER', 421, 44, { align: 'center' });

      // Meta Strip
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`Scope / Branch: ${branchLabel}`, 40, 80);
      doc.text(`Generated On: ${todayStr}`, 40, 95);
      doc.text(`Total Records: ${targetEmployees.length}`, 620, 80);
      // Staff signup code PDF intentionally omits authorizer identity and office.

      const tableHead = [
        [
          'Sr.',
          'Full Name',
          'Designation',
          'Branch / School Name',
          'Staff Signup Code',
          'Registration Status',
        ],
      ];

      const tableBody = targetEmployees.map((emp, index) => {
        const branchName = getBranchLabel(emp.branchId, emp);
        // User instruction: unique code is the unique id as well
        const code = emp.signupCode || 'PENDING';
        const regStatus = emp.status === 'Inactive' ? 'Inactive' : (emp.signupStatus || (emp.userId ? 'Registered' : 'Not Registered'));

        return [
          String(emp.srNo || index + 1),
          emp.name,
          emp.designation || 'Staff',
          branchName,
          code,
          regStatus,
        ];
      });

      (doc as any).autoTable({
        head: tableHead,
        body: tableBody,
        startY: 110,
        margin: { left: 40, right: 40, bottom: 50 },
        theme: 'striped',
        styles: {
          fontSize: 9,
          cellPadding: 6,
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          lineWidth: 0.5,
        },
        headStyles: {
          fillColor: [30, 58, 138], // indigo-900
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
        },
        columnStyles: {
          0: { cellWidth: 35, halign: 'center' },
          1: { cellWidth: 150, fontStyle: 'bold' },
          2: { cellWidth: 120 },
          3: { cellWidth: 140 },
          4: { cellWidth: 140, fontStyle: 'bold', halign: 'center', textColor: [16, 185, 129] },
          5: { cellWidth: 117, halign: 'center', fontStyle: 'bold' },
        },
        didDrawPage: (data: any) => {
          const pageCount = doc.getNumberOfPages();
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `CONFIDENTIAL DOCUMENT: For Authorized HR & Institutional Principals Only · Page ${data.pageNumber} of ${pageCount}`,
            421,
            575,
            { align: 'center' }
          );
        },
      });

      // Register cryptographic audit if available
      try {
        await generateSecurePdf(
          firestore,
          doc,
          'Staff Signup Codes Register',
          currentUser?.uid || 'Unknown',
          userBranchId || 'Unknown',
          {
            approvalStatus: 'Approved',
            branchName: branchLabel,
            institutionName: branchLabel,
            suppressTopStamp: true,
          }
        );
      } catch (_) {}

      const cleanBranchName = branchLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`SGPC_Staff_Signup_Codes_${cleanBranchName}_${format(new Date(), 'yyyyMMdd')}.pdf`);

      toast({
        title: 'PDF Export Complete ✅',
        description: `Successfully exported ${targetEmployees.length} staff signup codes.`,
      });
    } catch (err: unknown) {
      console.error('PDF export error:', err);
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not generate PDF export.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  // 2. Individual Printable Signup Slips — registered and unregistered staff
  const handlePrintIndividualSlips = async (employeesToPrint: Employee[]) => {
    let targetEmployees: Employee[] = [];
    try {
      targetEmployees = await refreshStaffRegistrationStatus(employeesToPrint);
      if (selectedStatusFilter === 'Registered') {
        targetEmployees = targetEmployees.filter((emp) => emp.signupStatus === 'Registered' && emp.status !== 'Inactive');
      }
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Firebase Refresh Failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not verify live staff accounts. No PDF was generated.' });
      return;
    }
    if (targetEmployees.length === 0) {
      toast({ variant: 'destructive', title: 'No Staff Records', description: 'No staff records were selected for printing.' });
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast({
        variant: 'destructive',
        title: 'Popup Blocked',
        description: 'Please allow popups to open and print staff signup slips.',
      });
      return;
    }

    const todayStr = format(new Date(), 'dd-MMM-yyyy');

    const slipsHtml = targetEmployees
      .map((emp) => {
        const branchName = getBranchLabel(emp.branchId, emp);
        const staffUniqueId = emp.signupCode || emp.employeeId || emp.staffId || (emp.srNo ? `#${emp.srNo}` : emp.id.slice(0, 8));
        const code = emp.signupCode || 'PENDING';
        const regStatus = emp.status === 'Inactive' ? 'Inactive' : (emp.signupStatus || (emp.userId ? 'Registered' : 'Not Registered'));

        return `
        <div class="slip">
          <div class="slip-header">
            <div class="punjabi-title">ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ</div>
            <div class="inst-title">${branchName}</div>
            <div class="slip-badge">OFFICIAL STAFF PORTAL SIGNUP SLIP</div>
          </div>

          <div class="slip-body">
            <div class="field-row">
              <span class="label">Staff Full Name:</span>
              <span class="val font-lg">${emp.title ? emp.title + ' ' : ''}${emp.name}</span>
            </div>
            <div class="field-row">
              <span class="label">Designation:</span>
              <span class="val">${emp.designation || 'Staff'}</span>
            </div>
            <div class="field-row">
              <span class="label">Branch / Institution:</span>
              <span class="val">${branchName}</span>
            </div>
            <div class="field-row">
              <span class="label">Registration Status:</span>
              <span class="val">${regStatus}</span>
            </div>

            <div class="code-box">
              <div class="code-label">YOUR UNIQUE STAFF SIGNUP CODE:</div>
              <div class="code-value">${code}</div>
              <div class="code-instruct">Go to Staff Access Portal -> Click "New Staff? Sign Up" -> Enter this code along with your official email.</div>
            </div>
          </div>

          <div class="slip-footer">
            <div class="sig-col">
              <div class="sig-line">Staff Signature</div>
            </div>
            <div class="sig-col">
              <div class="sig-line">Principal / Branch Incharge Seal</div>
            </div>
          </div>
          <div class="meta">Issued: ${todayStr} · Keep this confidential. Single use only.</div>
        </div>
      `;
      })
      .join('<div class="page-break"></div>');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>SGPC Staff Signup Slips</title>
        <style>
          @page { size: A4; margin: 15mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 0; color: #0f172a; }
          .slip { border: 2px solid #0f172a; border-radius: 12px; padding: 24px; margin-bottom: 24px; position: relative; background: #fff; }
          .slip-header { text-align: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          .punjabi-title { font-size: 14pt; font-weight: 900; color: #0f172a; }
          .inst-title { font-size: 12pt; font-weight: 800; text-transform: uppercase; color: #1e3a8a; margin-top: 2px; }
          .slip-badge { display: inline-block; background: #0f172a; color: #fff; font-size: 9pt; font-weight: 900; padding: 3px 14px; border-radius: 4px; margin-top: 6px; letter-spacing: 1px; }
          .field-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; font-size: 10.5pt; }
          .field-row .label { color: #64748b; font-weight: 700; }
          .field-row .val { color: #0f172a; font-weight: 800; }
          .field-row .val.font-lg { font-size: 12pt; text-transform: uppercase; color: #0f172a; }
          .field-row .val.mono { font-family: monospace; font-size: 11pt; }
          .code-box { margin: 18px 0; padding: 14px; background: #f0fdf4; border: 2px solid #10b981; border-radius: 8px; text-align: center; }
          .code-label { font-size: 9pt; font-weight: 900; text-transform: uppercase; color: #047857; letter-spacing: 0.5px; }
          .code-value { font-family: monospace; font-size: 26pt; font-weight: 900; color: #065f46; letter-spacing: 4px; margin: 4px 0; }
          .code-instruct { font-size: 8.5pt; color: #047857; font-weight: 600; margin-top: 4px; }
          .slip-footer { display: flex; justify-content: space-between; margin-top: 36px; padding-top: 10px; }
          .sig-col { width: 42%; text-align: center; }
          .sig-line { border-top: 1px solid #0f172a; font-size: 9pt; font-weight: bold; padding-top: 5px; }
          .meta { font-size: 8pt; color: #94a3b8; text-align: center; margin-top: 14px; font-weight: bold; }
          .page-break { page-break-after: always; height: 1px; }
          @media print {
            body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
            .slip { page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        ${slipsHtml}
      </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 400);
  };

  if (!isAuthorized) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-xl font-bold text-xs border-indigo-300 text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100 shadow-sm gap-1.5"
            title="Download confidential Staff Signup Codes in bulk PDF or print slips"
          >
            <Download className="h-3.5 w-3.5 text-indigo-600" />
            <span>Download Signup Codes PDF</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-4xl max-h-[90vh] rounded-3xl p-6 flex flex-col gap-4">
        <DialogHeader className="pb-2 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-slate-900 tracking-tight">
                  Download All Staff Signup Codes PDF
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Branch-prefixed sequential codes (e.g. BAS01, NAB02) linked directly to Staff Dossier records.
                </DialogDescription>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleRegenerateCodes}
              disabled={isRegenerating || isAutoAssigning || filteredEmployees.length === 0}
              className="rounded-xl font-bold text-xs gap-1.5 border-rose-300 text-rose-800 bg-rose-50 hover:bg-rose-100"
              title="Regenerate unique codes for selected staff, or all staff in the current filter"
            >
              {isRegenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>{selectedEmployeeIds.size > 0 ? `Regenerate Selected (${selectedEmployeeIds.size})` : 'Regenerate All in Filter'}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleAutoGenerateMissingCodes}
              disabled={isAutoAssigning}
              className="rounded-xl font-bold text-xs gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
              title="Ensure all eligible staff have branch-prefixed codes"
            >
              {isAutoAssigning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              )}
              <span>Auto-Assign Missing Codes</span>
            </Button>
          </div>
        </DialogHeader>

        {/* Filter Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Branch Filter */}
          {isAdmin ? (
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Branch / School</Label>
              <Select value={selectedBranchFilter} onValueChange={setSelectedBranchFilter}>
                <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all">All Authorized Branches</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.branchName || b.name || b.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Branch</Label>
              <Input
                value={getBranchLabel(userBranchId)}
                disabled
                className="h-9 rounded-xl text-xs font-bold bg-slate-100"
              />
            </div>
          )}

          {/* Registration Status Filter */}
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-muted-foreground">Signup Status</Label>
            <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="Not Registered">Not Registered</SelectItem>
                <SelectItem value="Registered">Registered</SelectItem>
                <SelectItem value="Inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Designation Filter */}
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-muted-foreground">Designation</Label>
            <Select value={selectedDesignationFilter} onValueChange={setSelectedDesignationFilter}>
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50">
                <SelectValue placeholder="All Designations" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all">All Designations</SelectItem>
                {uniqueDesignations.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Staff Group Filter */}
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-muted-foreground">Staff Group</Label>
            <Select value={selectedGroupFilter} onValueChange={setSelectedGroupFilter}>
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50">
                <SelectValue placeholder="All Staff Groups" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all">All Staff Groups</SelectItem>
                {uniqueGroups.map((groupId) => (
                  <SelectItem key={groupId} value={groupId}>{groupId}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Search Box */}
          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-muted-foreground">Search</Label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Name, BAS01, Staff ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-8 text-xs rounded-xl bg-slate-50 font-bold"
              />
            </div>
          </div>
        </div>

        {/* Selection Status & Counter Bar */}
        <div className="flex items-center justify-between px-3 py-2 bg-slate-100/80 rounded-xl text-xs font-bold text-slate-700">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleToggleSelectAll}
              className="h-7 px-2 text-[11px] font-bold gap-1 text-slate-800"
            >
              {selectedEmployeeIds.size === filteredEmployees.length && filteredEmployees.length > 0 ? (
                <>
                  <CheckSquare className="h-3.5 w-3.5 text-primary" />
                  <span>Deselect All</span>
                </>
              ) : (
                <>
                  <Square className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Select All ({filteredEmployees.length})</span>
                </>
              )}
            </Button>
            {selectedEmployeeIds.size > 0 && (
              <Badge variant="outline" className="text-[10px] font-bold bg-white text-indigo-700">
                {selectedEmployeeIds.size} Selected
              </Badge>
            )}
          </div>

          <div className="text-[11px] text-muted-foreground">
            Displaying {filteredEmployees.length} of {authorizedEmployees.length} staff records
          </div>
        </div>

        {/* Staff Table Preview */}
        <ScrollArea className="h-72 border rounded-2xl overflow-hidden bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-700 sticky top-0 border-b">
              <tr>
                <th className="p-2.5 w-10 text-center font-bold">Select</th>
                <th className="p-2.5 w-12 text-center font-bold">Sr.</th>
                <th className="p-2.5 text-left font-bold">Full Name</th>
                <th className="p-2.5 text-left font-bold">Designation</th>
                <th className="p-2.5 text-left font-bold">Branch / School</th>
                <th className="p-2.5 text-center font-bold">Signup Code</th>
                <th className="p-2.5 text-center font-bold">Status</th>
                <th className="p-2.5 text-center font-bold">Slip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground font-semibold">
                    No matching staff records found for the selected filters.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp, index) => {
                  const isChecked = selectedEmployeeIds.has(emp.id);
                  const branchName = getBranchLabel(emp.branchId, emp);
                  const code = emp.signupCode || 'PENDING';
                  const regStatus =
                    emp.status === 'Inactive'
                      ? 'Inactive'
                      : emp.signupStatus || (emp.userId ? 'Registered' : 'Not Registered');

                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-slate-50 transition-colors ${isChecked ? 'bg-indigo-50/30' : ''}`}
                    >
                      <td className="p-2.5 text-center">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => handleToggleEmployee(emp.id)}
                          aria-label={`Select ${emp.name}`}
                        />
                      </td>
                      <td className="p-2.5 text-center font-mono text-muted-foreground">{emp.srNo || index + 1}</td>
                      <td className="p-2.5 font-bold text-slate-900">{emp.name}</td>
                      <td className="p-2.5 text-muted-foreground font-medium">{emp.designation || 'Staff'}</td>
                      <td className="p-2.5 text-slate-700">{branchName}</td>
                      <td className="p-2.5 text-center">
                        <span className="font-mono font-black text-xs px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {code}
                        </span>
                      </td>
                      <td className="p-2.5 text-center">
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-bold uppercase ${
                            regStatus === 'Registered'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              : regStatus === 'Inactive'
                              ? 'bg-rose-50 text-rose-700 border-rose-300'
                              : 'bg-amber-50 text-amber-700 border-amber-300'
                          }`}
                        >
                          {regStatus}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handlePrintIndividualSlips([emp])}
                          className="h-7 w-7 p-0 rounded-lg hover:bg-slate-200"
                          title="Print individual signup slip"
                        >
                          <Printer className="h-3.5 w-3.5 text-slate-600" />
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollArea>

        {/* Footer Actions */}
        <DialogFooter className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t">
          <div className="text-xs text-muted-foreground font-medium">
            {selectedEmployeeIds.size > 0
              ? `Exporting ${selectedEmployeeIds.size} selected staff records`
              : `Exporting all ${filteredEmployees.length} filtered staff records`}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const target =
                  selectedEmployeeIds.size > 0
                    ? filteredEmployees.filter((e) => selectedEmployeeIds.has(e.id))
                    : filteredEmployees;
                handlePrintIndividualSlips(target);
              }}
              disabled={filteredEmployees.length === 0}
              className="rounded-xl font-bold text-xs gap-1.5 h-9"
            >
              <Printer className="h-3.5 w-3.5 text-slate-600" />
              <span>Print Individual Slips</span>
            </Button>

            <Button
              size="sm"
              onClick={handleExportBulkPdf}
              disabled={isGenerating || filteredEmployees.length === 0}
              className="rounded-xl font-black text-xs gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white shadow-md h-9 px-4"
            >
              {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Download Full PDF Register</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
