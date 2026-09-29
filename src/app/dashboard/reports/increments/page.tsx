'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  Download, 
  Loader2, 
  TrendingUp, 
  Search, 
  FileSpreadsheet, 
  ChevronLeft, 
  Filter, 
  Printer, 
  Award, 
  Layers, 
  Gift, 
  Calendar, 
  FileCheck2, 
  Eye, 
  ShieldCheck, 
  DollarSign, 
  Building2, 
  Users,
  RotateCcw,
  Sparkles,
  Trash2
} from 'lucide-react';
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
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useRouter } from 'next/navigation';
import { format, isValid } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Suspense } from 'react';
import { IncrementDetailModal, currencyFormatter } from '@/components/salary/increment-management-dialogs';
import type { Increment, Employee } from '@/lib/types';

interface FlatIncrementAuditItem extends Increment {
  employeeName: string;
  employeeId: string;
  employeeSrNo?: number;
  biometricId?: string;
  designation: string;
  groupId?: string;
  branchId: string;
  rawEmployee: Employee;
}

function formatDateSafe(dateStr?: string, fmt: string = 'dd/MM/yyyy') {
  if (!dateStr) return '---';
  try {
    const d = new Date(dateStr);
    return isValid(d) ? format(d, fmt) : dateStr;
  } catch {
    return dateStr;
  }
}

function IncrementReportContent() {
  const { 
    employees, 
    employeeGroups, 
    currentUserRole, 
    safeNonAdminUsers, 
    selectedUserIdForAdmin, 
    setSelectedUserIdForAdmin,
    getEntityName,
    getGroupName,
    deleteEmployeeIncrement,
    approveEmployeeIncrement,
  currentUser,
  currentUserProfile,
} = useData();
  const { toast } = useToast();
  const router = useRouter();

  const isSuperAdmin = currentUserRole === 'admin';
  const isBranchAdmin = currentUserRole === 'branch';
  const canApprove = isSuperAdmin || isBranchAdmin;

  const handleDeleteIncrement = async (employeeId: string, incrementId: string, employeeName: string) => {
    try {
      await deleteEmployeeIncrement(employeeId, incrementId);
      toast({
        title: 'Increment Rolled Back & Reverted',
        description: `Successfully deleted increment entry for ${employeeName}. Base pay and allowances realigned.`
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error Deleting Increment',
        description: err.message || 'Failed to remove increment.'
      });
    }
  };

  const handleApproveIncrement = async (employeeId: string, incrementId: string, employeeName: string) => {
    try {
      await approveEmployeeIncrement(employeeId, incrementId);
      toast({
        title: 'Increment Sanction Approved',
        description: `Marked increment approved in official registry for ${employeeName}.`
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Approval Error',
        description: err.message || 'Failed to approve increment.'
      });
    }
  };

  // Filters State
  const [searchQuery, setSearchQuery] = React.useState('');
  const [groupFilter, setGroupFilter] = React.useState('all');
  const [payScaleFilter, setPayScaleFilter] = React.useState('all');
  const [gradeFilter, setGradeFilter] = React.useState('all');
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [selectedItemForModal, setSelectedItemForModal] = React.useState<FlatIncrementAuditItem | null>(null);

  const isAdmin = isSuperAdmin;

  // Extract all flat increment entries across all employees
  const allIncrementsData: FlatIncrementAuditItem[] = React.useMemo(() => {
    const list: FlatIncrementAuditItem[] = [];
    (employees || []).forEach(emp => {
      if (emp.increments && emp.increments.length > 0) {
        emp.increments.forEach(inc => {
          list.push({
            ...inc,
            employeeName: emp.name,
            employeeId: emp.id,
            employeeSrNo: emp.srNo,
            biometricId: emp.biometricId,
            designation: inc.designation || emp.designation,
            groupId: emp.groupId,
            branchId: emp.branchId,
            rawEmployee: emp
          });
        });
      }
    });
    return list;
  }, [employees]);

  // Unique Pay Scales and Grades for filter dropdowns
  const availablePayScales = React.useMemo(() => {
    const set = new Set<string>();
    allIncrementsData.forEach(item => {
      if (item.payScaleName) set.add(item.payScaleName);
    });
    return Array.from(set).sort();
  }, [allIncrementsData]);

  const availableGrades = React.useMemo(() => {
    const set = new Set<string>();
    allIncrementsData.forEach(item => {
      if (item.grade) set.add(item.grade);
    });
    return Array.from(set).sort();
  }, [allIncrementsData]);

  // Filtered dataset
  const filteredData = React.useMemo(() => {
    let list = [...allIncrementsData];

    if (isAdmin && selectedUserIdForAdmin) {
      list = list.filter(item => item.branchId === selectedUserIdForAdmin);
    }

    if (groupFilter !== 'all') {
      list = list.filter(item => item.groupId === groupFilter);
    }

    if (payScaleFilter !== 'all') {
      list = list.filter(item => item.payScaleName === payScaleFilter);
    }

    if (gradeFilter !== 'all') {
      list = list.filter(item => item.grade === gradeFilter);
    }

    if (categoryFilter !== 'all') {
      list = list.filter(item => (item.category || 'Annual Increment') === categoryFilter);
    }

    if (fromDate) {
      const fromTime = new Date(fromDate).getTime();
      list = list.filter(item => {
        const itemTime = new Date(item.effectiveDate || item.date).getTime();
        return itemTime >= fromTime;
      });
    }

    if (toDate) {
      const toTime = new Date(toDate).getTime() + 86400000; // end of day
      list = list.filter(item => {
        const itemTime = new Date(item.effectiveDate || item.date).getTime();
        return itemTime <= toTime;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(item => 
        item.employeeName.toLowerCase().includes(q) ||
        (item.designation && item.designation.toLowerCase().includes(q)) ||
        (item.biometricId && String(item.biometricId).includes(q)) ||
        (item.payScaleName && item.payScaleName.toLowerCase().includes(q)) ||
        (item.grade && item.grade.toLowerCase().includes(q)) ||
        (item.orderNumber && item.orderNumber.toLowerCase().includes(q)) ||
        (item.sanctionedBy && item.sanctionedBy.toLowerCase().includes(q)) ||
        (item.remarks && item.remarks.toLowerCase().includes(q)) ||
        (item.recordedByName && item.recordedByName.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => new Date(b.effectiveDate || b.date).getTime() - new Date(a.effectiveDate || a.date).getTime());
  }, [allIncrementsData, isAdmin, selectedUserIdForAdmin, groupFilter, payScaleFilter, gradeFilter, categoryFilter, fromDate, toDate, searchQuery]);

  // Executive KPI Metrics
  const auditKPIs = React.useMemo(() => {
    let totalMonthlyDiff = 0;
    let totalExtraBenefits = 0;
    let promotionsCount = 0;
    const staffSet = new Set<string>();

    filteredData.forEach(item => {
      const diff = (item.newAmount || 0) - (item.previousAmount || 0);
      totalMonthlyDiff += diff;
      totalExtraBenefits += (item.extraBenefitsTotal || 0);
      staffSet.add(item.employeeId);
      if (item.category === 'Promotion' || item.category === 'Pay Scale Revision') {
        promotionsCount++;
      }
    });

    const totalAnnualImpact = totalMonthlyDiff * 12;

    return {
      totalCount: filteredData.length,
      staffCount: staffSet.size,
      totalMonthlyDiff,
      totalAnnualImpact,
      totalExtraBenefits,
      promotionsCount
    };
  }, [filteredData]);

  // Reset Filters
  const resetFilters = () => {
    setSearchQuery('');
    setGroupFilter('all');
    setPayScaleFilter('all');
    setGradeFilter('all');
    setCategoryFilter('all');
    setFromDate('');
    setToDate('');
  };

  // Export to Excel (xlsx)
  const handleExportExcel = () => {
    if (filteredData.length === 0) {
      toast({ variant: 'destructive', title: 'Export Empty', description: 'No records available to export.' });
      return;
    }

    const excelRows = filteredData.map((inc, index) => {
      const diff = (inc.newAmount || 0) - (inc.previousAmount || 0);
      const diffPct = inc.previousAmount > 0 ? ((diff / inc.previousAmount) * 100).toFixed(2) : '0';

      return {
        'Sr. No': index + 1,
        'Effective Date': formatDateSafe(inc.effectiveDate, 'yyyy-MM-dd'),
        'Staff Identity': inc.employeeName.toUpperCase(),
        'Registry Index': inc.employeeSrNo || '',
        'Biometric ID': inc.biometricId || '',
        'Designation': inc.designation,
        'Department / Group': getGroupName(inc.groupId),
        'Category / Event': inc.category || 'Annual Increment',
        'Pay Scale Name': inc.payScaleName || '---',
        'Grade': inc.grade || '---',
        'Order / Sanction Ref': inc.orderNumber || '---',
        'Sanction Date': formatDateSafe(inc.orderDate, 'yyyy-MM-dd'),
        'Sanctioned By': inc.sanctionedBy || '---',
        'Previous Base Pay (INR)': inc.previousAmount,
        'Increment Amount (INR)': diff,
        'Increment Percentage': `${diffPct}%`,
        'Revised Base Pay (INR)': inc.newAmount,
        'Monthly Extra Benefits (INR)': inc.extraBenefitsTotal || 0,
        'Total Revised Gross Pay (INR)': inc.newGrossAmount || (inc.newAmount + (inc.extraBenefitsTotal || 0)),
        'Annual Financial Impact (INR)': diff * 12,
        'Audit Remarks': inc.remarks || '---',
        'Recorded By': inc.recordedByName || '---',
        'Recorded Timestamp': formatDateSafe(inc.date, 'yyyy-MM-dd HH:mm'),
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(excelRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Increment Audit');

    // Auto width
    const max_width = excelRows.reduce((w, r) => Math.max(w, 20), 10);
    worksheet['!cols'] = Array(23).fill({ wch: max_width });

    XLSX.writeFile(workbook, `Staff_Increment_Audit_Register_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
    toast({ title: 'Excel Export Ready', description: 'Comprehensive audit register downloaded.' });
  };

  // Export to PDF
  const handleExportPdf = async () => {
    if (filteredData.length === 0) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    // Institutional Title & Header
    doc.setFillColor(15, 23, 42); // Slate-900
    doc.rect(0, 0, pageWidth, 55, 'F');

    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('SGPC INSTITUTIONAL AUDIT REGISTER: STAFF INCREMENTS & PAY REVISIONS', pageWidth / 2, 26, { align: 'center' });

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(`Permanent Career Adjustment & Liability Trail | Generated: ${format(new Date(), 'PPP p')} | Scope: ${filteredData.length} records`, pageWidth / 2, 42, { align: 'center' });

    // Summary Metric Sub-banner
    doc.setFillColor(248, 250, 252);
    doc.rect(20, 65, pageWidth - 40, 28, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(20, 65, pageWidth - 40, 28, 'S');

    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Revisions: ${auditKPIs.totalCount}  |  Staff Affected: ${auditKPIs.staffCount}  |  Net Monthly Base Increase: INR ${currencyFormatter.format(auditKPIs.totalMonthlyDiff)}  |  Annual Budget Impact: INR ${currencyFormatter.format(auditKPIs.totalAnnualImpact)}  |  Promotions/Upgradations: ${auditKPIs.promotionsCount}`, 30, 82);

    const head = [[
      '#',
      'Effective',
      'Staff Identity',
      'Designation',
      'Category',
      'Pay Scale & Grade',
      'Order Ref #',
      'Prev Base',
      'Increment',
      'New Base',
      'Extra Perks',
      'Gross Pay',
      'Remarks'
    ]];

    const body = filteredData.map((inc, i) => {
      const diff = (inc.newAmount || 0) - (inc.previousAmount || 0);
      const diffPct = inc.previousAmount > 0 ? ((diff / inc.previousAmount) * 100).toFixed(1) : '0';

      return [
        i + 1,
        formatDateSafe(inc.effectiveDate, 'dd/MM/yy'),
        inc.employeeName.toUpperCase(),
        inc.designation.substring(0, 16),
        inc.category || 'Annual',
        `${inc.payScaleName || '---'}\n${inc.grade ? `(${inc.grade})` : ''}`,
        inc.orderNumber || '---',
        currencyFormatter.format(inc.previousAmount),
        `${diff >= 0 ? '+' : ''}${currencyFormatter.format(diff)} (${diffPct}%)`,
        currencyFormatter.format(inc.newAmount),
        currencyFormatter.format(inc.extraBenefitsTotal || 0),
        currencyFormatter.format(inc.newGrossAmount || (inc.newAmount + (inc.extraBenefitsTotal || 0))),
        (inc.remarks || '---').substring(0, 30)
      ];
    });

    (doc as any).autoTable({
      head,
      body,
      startY: 102,
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 3, textColor: [30, 41, 59] },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: [250, 250, 250] },
      margin: { left: 20, right: 20 },
      didDrawPage: (data: any) => {
        // Footer page numbers
        const pageCount = (doc as any).internal.getNumberOfPages();
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        doc.text(`Page ${data.pageNumber} of ${pageCount} • SGPC Institutional Audit System`, pageWidth / 2, doc.internal.pageSize.getHeight() - 12, { align: 'center' });
      }
    });

    await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`Increment_Audit_Report_${format(new Date(), 'yyyyMMdd')}.pdf`);
    toast({ title: 'PDF Generated', description: 'Landscape audit report exported successfully.' });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 text-slate-900 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="rounded-full h-10 w-10 border shadow-xs text-slate-900 hover:bg-slate-100"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight uppercase text-slate-900 flex items-center gap-3">
              Staff Increment Audit Journal
              <Badge className="bg-amber-500 text-white font-black text-[10px] uppercase tracking-wider px-2.5 py-0.5">
                Audit Trail
              </Badge>
            </h1>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              Permanent institutional registry of all career increments, promotions, pay scale jumps, and extra benefits.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button
            variant="outline"
            onClick={() => window.print()}
            className="rounded-xl font-bold h-10 border-slate-300 text-slate-700 bg-white hover:bg-slate-50 shadow-xs"
          >
            <Printer className="mr-2 h-4 w-4" /> Print Journal
          </Button>
          <Button
            variant="outline"
            onClick={handleExportExcel}
            disabled={filteredData.length === 0}
            className="rounded-xl font-bold h-10 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs"
          >
            <FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-600" /> Export Excel
          </Button>
          <Button
            onClick={handleExportPdf}
            disabled={filteredData.length === 0}
            className="rounded-xl font-black h-10 shadow-lg bg-amber-500 hover:bg-amber-600 text-white"
          >
            <Download className="mr-2 h-4 w-4" /> Export Audit PDF
          </Button>
        </div>
      </div>

      {/* Executive Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Card className="rounded-3xl border-none shadow-md bg-white p-5 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Total Revisions
          </span>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-black text-slate-800">{auditKPIs.totalCount}</p>
            <span className="text-[10px] font-bold text-slate-500">across {auditKPIs.staffCount} staff</span>
          </div>
        </Card>

        <Card className="rounded-3xl border-none shadow-md bg-emerald-50/70 border border-emerald-100 p-5 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
            Net Monthly Increment
          </span>
          <p className="text-2xl font-black text-emerald-800">
            {currencyFormatter.format(auditKPIs.totalMonthlyDiff)}
          </p>
        </Card>

        <Card className="rounded-3xl border-none shadow-md bg-amber-50/70 border border-amber-100 p-5 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 block">
            Annual Budget Impact
          </span>
          <p className="text-2xl font-black text-amber-800">
            {currencyFormatter.format(auditKPIs.totalAnnualImpact)}
          </p>
        </Card>

        <Card className="rounded-3xl border-none shadow-md bg-indigo-50/70 border border-indigo-100 p-5 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 block">
            Extra Monthly Perks
          </span>
          <p className="text-2xl font-black text-indigo-900">
            {currencyFormatter.format(auditKPIs.totalExtraBenefits)}
          </p>
        </Card>

        <Card className="rounded-3xl border-none shadow-md bg-purple-50/70 border border-purple-100 p-5 space-y-1 col-span-2 sm:col-span-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 block">
            Promotions & Upgrades
          </span>
          <p className="text-2xl font-black text-purple-900">{auditKPIs.promotionsCount}</p>
        </Card>
      </div>

      {/* Filter Matrix Card */}
      <Card className="rounded-[2rem] border-none shadow-lg bg-white/70 backdrop-blur-md overflow-hidden text-slate-900 no-print">
        <CardHeader className="bg-slate-50/70 border-b py-4 px-7 flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500" />
            <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-700">Audit Scope & Query Filters</CardTitle>
          </div>
          {(groupFilter !== 'all' || payScaleFilter !== 'all' || gradeFilter !== 'all' || categoryFilter !== 'all' || searchQuery || fromDate || toDate) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-7 text-[10px] font-bold text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3 mr-1" /> Reset Filters
            </Button>
          )}
        </CardHeader>

        <CardContent className="p-7 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {isAdmin && (
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">Branch Scope</Label>
              <Select value={selectedUserIdForAdmin || 'all'} onValueChange={v => setSelectedUserIdForAdmin(v === 'all' ? null : v)}>
                <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold shadow-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all" className="font-bold text-xs text-primary">All Branches</SelectItem>
                  {(safeNonAdminUsers || []).map(u => <SelectItem key={u.uid} value={u.uid} className="font-bold text-xs">{u.displayName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">Department</Label>
            <Select value={groupFilter} onValueChange={setGroupFilter}>
              <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold shadow-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all" className="font-bold text-xs">All Departments</SelectItem>
                {(employeeGroups || []).map(g => <SelectItem key={g.id} value={g.id} className="font-bold text-xs">{g.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">Event Category</Label>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold shadow-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all" className="font-bold text-xs">All Categories</SelectItem>
                <SelectItem value="Annual Increment" className="font-bold text-xs">Annual Increment</SelectItem>
                <SelectItem value="Promotion" className="font-bold text-xs">Promotion</SelectItem>
                <SelectItem value="Pay Scale Revision" className="font-bold text-xs">Pay Scale Revision</SelectItem>
                <SelectItem value="Special Increment" className="font-bold text-xs">Special Increment</SelectItem>
                <SelectItem value="Stagnation Increment" className="font-bold text-xs">Stagnation Increment</SelectItem>
                <SelectItem value="DA Hike" className="font-bold text-xs">DA Hike</SelectItem>
                <SelectItem value="Contractual Revision" className="font-bold text-xs">Contractual Revision</SelectItem>
                <SelectItem value="Other" className="font-bold text-xs">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">Pay Scale</Label>
            <Select value={payScaleFilter} onValueChange={setPayScaleFilter}>
              <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold shadow-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all" className="font-bold text-xs">All Pay Scales</SelectItem>
                {availablePayScales.map(scale => (
                  <SelectItem key={scale} value={scale} className="font-bold text-xs">{scale}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">From Date</Label>
            <Input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold shadow-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">To Date</Label>
            <Input
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold shadow-xs"
            />
          </div>

          <div className="space-y-1 sm:col-span-2 md:col-span-4 lg:col-span-6">
            <Label className="text-[10px] font-black uppercase text-slate-500 ml-1">Universal Search</Label>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by staff identity, biometric ID, designation, order reference #, pay scale, grade, remarks, author..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="h-11 pl-10 rounded-2xl bg-white border-slate-200 text-xs font-bold shadow-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Audit Registry Table */}
      <Card className="rounded-[2.5rem] border-none shadow-2xl overflow-hidden bg-white text-slate-900 print:shadow-none print:rounded-none print:border">
        <CardHeader className="bg-slate-900 text-white py-6 px-8 flex-row items-center justify-between no-print">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10 text-amber-400">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-lg font-black uppercase tracking-tight">Institutional Increment Ledger</CardTitle>
              <CardDescription className="text-xs text-white/50 font-medium">Verified historical log of all staff pay revisions.</CardDescription>
            </div>
          </div>
          <Badge className="bg-amber-500 text-white font-black text-xs uppercase px-4 py-1.5 shadow-sm">
            {filteredData.length} RECORDED ENTRIES
          </Badge>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-100 print:bg-slate-200">
              <TableRow className="border-b border-slate-200">
                <TableHead className="pl-6 py-4 text-[10px] font-black uppercase tracking-wider text-slate-800">Effective Date</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-800">Staff Identity</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-800">Pay Scale & Grade</TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-wider text-slate-800">Order / Authority</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-wider text-slate-800">Prev Base</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-wider text-slate-800">Adjustment</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-wider text-slate-800 text-emerald-800">Revised Base</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-wider text-slate-800 text-indigo-800">Extra Perks</TableHead>
                <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-wider text-slate-800 no-print">Audit Slip</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredData.length > 0 ? (
                filteredData.map((inc, idx) => {
                  const diff = (inc.newAmount || 0) - (inc.previousAmount || 0);
                  const isIncrease = (inc.type === 'increase') || diff >= 0;
                  const diffPct = inc.previousAmount > 0 ? ((diff / inc.previousAmount) * 100).toFixed(1) : '0';

                  return (
                    <TableRow key={inc.id || idx} className="border-b border-slate-100 hover:bg-amber-50/25 transition-colors text-xs font-medium">
                      <TableCell className="pl-6 font-bold text-slate-700">
                        <div>{formatDateSafe(inc.effectiveDate)}</div>
                        <span className="text-[9px] font-medium text-slate-400">Order: {formatDateSafe(inc.orderDate, 'dd/MM/yy')}</span>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-slate-800 uppercase">{inc.employeeName}</span>
                            {inc.employeeSrNo && (
                              <span className="text-[9px] font-bold text-slate-400">#{inc.employeeSrNo}</span>
                            )}
                          </div>
                          <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-70 truncate max-w-[170px]">
                            {inc.designation} • {getGroupName(inc.groupId)}
                          </span>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col space-y-1">
                          <span className="font-bold text-slate-800 truncate max-w-[150px]" title={inc.payScaleName || 'Standard'}>
                            {inc.payScaleName || 'Standard Scale'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            {inc.grade && (
                              <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 px-1 rounded-xs">
                                {inc.grade}
                              </span>
                            )}
                            <Badge variant="outline" className={cn(
                              "text-[8px] font-black uppercase px-1 py-0 h-4 border-none",
                              isIncrease ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                            )}>
                              {inc.category || 'Annual'}
                            </Badge>
                            {(inc.status === 'Approved' || inc.isApproved) ? (
                              <Badge className="bg-emerald-600 text-white font-black text-[8px] uppercase px-1.5 py-0 h-4 border-none">
                                ✓ Approved
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-500 text-white font-black text-[8px] uppercase px-1.5 py-0 h-4 border-none">
                                ⏳ Pending Review
                              </Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-mono font-bold text-[11px] text-slate-700 truncate max-w-[120px]" title={inc.orderNumber || '---'}>
                            {inc.orderNumber || '---'}
                          </span>
                          <span className="text-[9px] font-medium text-slate-400 truncate max-w-[120px]">
                            By: {inc.sanctionedBy || 'Institutional Board'}
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="text-right font-bold text-slate-400">
                        {currencyFormatter.format(inc.previousAmount)}
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex flex-col items-end">
                          <span className={cn("font-black", isIncrease ? "text-emerald-700" : "text-rose-700")}>
                            {isIncrease ? '+' : ''}{currencyFormatter.format(diff)}
                          </span>
                          <span className="text-[9px] font-bold text-slate-400">({diffPct}%)</span>
                        </div>
                      </TableCell>

                      <TableCell className="text-right font-black text-emerald-800 text-sm">
                        {currencyFormatter.format(inc.newAmount)}
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex flex-col items-end">
                          <span className="font-bold text-indigo-700">
                            {currencyFormatter.format(inc.extraBenefitsTotal || 0)}
                          </span>
                          {inc.extraBenefits && inc.extraBenefits.length > 0 && (
                            <span className="text-[8px] font-bold text-slate-400 truncate max-w-[100px]">
                              {inc.extraBenefits.length} Perk(s)
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right pr-6 no-print">
                        <div className="flex justify-end items-center gap-1.5">
                          {!(inc.status === 'Approved' || inc.isApproved) && canApprove && (
                            <Button
                              size="sm"
                              onClick={() => handleApproveIncrement(inc.employeeId, inc.id, inc.employeeName)}
                              className="h-7 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[9px] uppercase shadow-xs"
                            >
                              Approve
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedItemForModal(inc)}
                            className="h-8 px-2.5 rounded-xl bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 font-bold text-xs"
                          >
                            <Eye className="h-3.5 w-3.5 mr-1 text-amber-600" /> View Slip
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 rounded-xl text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                title="Delete & Rollback Wrong Increment"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="rounded-3xl border-none shadow-2xl p-6 text-slate-900 bg-white">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-lg font-black text-slate-900">
                                  Delete / Rollback Wrong Increment Entry?
                                </AlertDialogTitle>
                                <AlertDialogDescription className="text-xs font-medium text-slate-600 space-y-2">
                                  <p>
                                    Are you sure you want to delete the increment record for <b>{inc.employeeName}</b> (effective: <b>{formatDateSafe(inc.effectiveDate)}</b>)?
                                  </p>
                                  <p className="text-amber-700 font-bold bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                                    ℹ️ Deleting an incorrectly recorded entry will immediately revert base salary ({currencyFormatter.format(inc.previousAmount || 0)}) and attached allowances in the employee master record.
                                  </p>
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter className="pt-3">
                                <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDeleteIncrement(inc.employeeId, inc.id, inc.employeeName)}
                                  className="rounded-xl font-black bg-rose-600 hover:bg-rose-700 text-white"
                                >
                                  Delete & Revert Pay
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="h-64 text-center text-muted-foreground italic font-medium">
                    No increment or pay revision records identified in the selected audit scope.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Audit Detail Modal when row clicked */}
      {selectedItemForModal && (
        <IncrementDetailModal
          employee={selectedItemForModal.rawEmployee}
          increment={selectedItemForModal}
          open={!!selectedItemForModal}
          onOpenChange={(op) => !op && setSelectedItemForModal(null)}
        />
      )}
    </div>
  );
}

export default function IncrementReportPage() {
  return (
    <Suspense fallback={<div className="flex h-64 items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" /></div>}>
      <IncrementReportContent />
    </Suspense>
  );
}
