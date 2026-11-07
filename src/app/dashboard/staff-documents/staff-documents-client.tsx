'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  FileText,
  FileCheck,
  GraduationCap,
  Upload,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Filter,
  ShieldCheck,
  Eye,
  AlertTriangle,
  AlertCircle,
  User,
  Users,
  Sparkles,
  Download,
  Calendar,
  Layers,
  ArrowRight,
  UserCheck
} from 'lucide-react';
import Link from 'next/link';
import { UploadStaffDocumentDialog } from '@/components/staff-documents/upload-staff-document-dialog';
import { StaffDocumentPreviewDialog } from '@/components/staff-documents/staff-document-preview-dialog';
import { EmployeeDocumentsDialog } from '@/components/staff-documents/employee-documents-dialog';
import { StaffDossierDialog } from '@/components/staff-documents/staff-dossier-dialog';
import { AddStaffDossierDialog } from '@/components/staff-documents/add-staff-dossier-dialog';
import { BulkUpdateStaffDossierDialog } from '@/components/staff-documents/bulk-update-staff-dossier-dialog';
import { RequestProfileUpdateDialog } from '@/components/staff-documents/request-profile-update-dialog';
import { ProfileUpdatesApprovalTab } from '@/components/staff-documents/profile-updates-approval-tab';
import { StaffVerificationDashboard } from '@/components/verification/staff-verification-dashboard';
import { DownloadSignupCodesDialog } from '@/components/staff-documents/download-signup-codes-dialog';
import type { StaffDocument, StaffDocumentType } from '@/lib/types';
import { format, parseISO, isValid } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { hasPermission } from '@/lib/permission-presets';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function StaffDocumentsClient() {
  const { toast } = useToast();
  const {
    staffDocuments,
    staffProfileUpdateRequests,
    employees,
    verifyStaffDocument,
    currentUser,
    currentUserProfile,
    currentUserRole,
    isLoading,
  } = useData();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
  const [selectedDoc, setSelectedDoc] = React.useState<StaffDocument | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('verification-desk');
  const [isBulkVerifying, setIsBulkVerifying] = React.useState(false);
  const [rosterSearch, setRosterSearch] = React.useState('');
  const [rosterFilter, setRosterFilter] = React.useState<'all' | 'needs-documents' | 'has-pending' | 'verified'>('all');

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch' || (currentUserRole as string) === 'principal' || String(currentUserProfile?.role || '').toLowerCase() === 'branch';
  const canVerify =
    isAdmin ||
    isBranch ||
    currentUserProfile?.assignedDuties?.['canVerifyStaffDocuments'] === true ||
    currentUserProfile?.assignedDuties?.['canVerifyStaffData'] === true;
  const canRequestDossierUpdates =
    currentUserRole === 'user' &&
    hasPermission(
      'canRequestStaffProfileUpdates',
      currentUserRole,
      currentUserProfile?.assignedDuties
    );

  // If regular user with no verifier permission, default to personal dossier tab
  React.useEffect(() => {
    if (!canVerify && activeTab === 'verification-desk') {
      setActiveTab('my-dossier');
    }
  }, [canVerify, activeTab]);

  const allDocs = staffDocuments || [];

  const pendingDocs = React.useMemo(() => {
    return allDocs.filter((d) => d.status === 'Pending');
  }, [allDocs]);

  const verifiedDocs = React.useMemo(() => {
    return allDocs.filter((d) => d.status === 'Verified');
  }, [allDocs]);

  const rejectedDocs = React.useMemo(() => {
    return allDocs.filter((d) => d.status === 'Rejected');
  }, [allDocs]);

  const myDocs = React.useMemo(() => {
    if (!currentUser) return [];
    return allDocs.filter(
      (d) =>
        d.uploadedBy === currentUser.uid ||
        d.staffUserId === currentUser.uid ||
        (currentUserProfile?.displayName &&
          d.staffName.toLowerCase() === currentUserProfile.displayName.toLowerCase())
    );
  }, [allDocs, currentUser, currentUserProfile]);

  // Filtered documents for master matrix
  const filteredDocs = React.useMemo(() => {
    let list = [...allDocs];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) =>
          d.staffName.toLowerCase().includes(q) ||
          d.documentTitle.toLowerCase().includes(q) ||
          d.documentType.toLowerCase().includes(q) ||
          (d.documentNumber && d.documentNumber.toLowerCase().includes(q)) ||
          (d.designation && d.designation.toLowerCase().includes(q))
      );
    }

    if (selectedCategory !== 'all') {
      list = list.filter((d) => d.documentType === selectedCategory);
    }

    if (selectedStatus !== 'all') {
      list = list.filter((d) => d.status === selectedStatus);
    }

    return list.sort(
      (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    );
  }, [allDocs, searchQuery, selectedCategory, selectedStatus]);

  const staffDirectoryRows = React.useMemo(() => {
    const query = rosterSearch.trim().toLowerCase();
    return (employees || []).map((employee) => {
      const docs = allDocs.filter((doc) =>
        doc.employeeId === employee.id ||
        doc.staffName.toLowerCase() === employee.name.toLowerCase()
      );
      const verifiedCount = docs.filter((doc) => doc.status === 'Verified').length;
      const pendingCount = docs.filter((doc) => doc.status === 'Pending').length;
      const requiredDocsPresent =
        docs.some((doc) => doc.documentType === 'DMC / Academic Transcript') &&
        docs.some((doc) => doc.documentType === 'Joining Report / Joining Letter');
      return { employee, docs, verifiedCount, pendingCount, requiredDocsPresent };
    }).filter(({ employee, docs, verifiedCount, pendingCount, requiredDocsPresent }) => {
      const matchesSearch = !query || [
        employee.name,
      const matchesSearch = !query || [
        employee.name,
        employee.staffId,
        employee.employeeId,
        employee.id,
        employee.designation,
        employee.primarySubject,
        employee.facultyType,
        employee.branchName,
      ].some((value) => String(value || '').toLowerCase().includes(query));
      if (!matchesSearch) return false;
      if (rosterFilter === 'needs-documents') return !requiredDocsPresent;
      if (rosterFilter === 'has-pending') return pendingCount > 0;
      if (rosterFilter === 'verified') return docs.length > 0 && verifiedCount === docs.length;
      return true;
    }).sort((a, b) => String(a.employee.name || '').localeCompare(String(b.employee.name || '')));
  }, [employees, allDocs, rosterSearch, rosterFilter]);

  const exportStaffDirectory = () => {
    const headers = ['Staff Name', 'Staff ID', 'Designation', 'Faculty Type', 'Subject', 'Branch', 'Document Count', 'Verified Documents', 'Pending Documents', 'DMC Present', 'Joining Report Present'];
    const rows = staffDirectoryRows.map(({ employee, docs, verifiedCount, pendingCount }) => [
      employee.name || '',
      employee.staffId || employee.employeeId || employee.id || '',
      employee.designation || '',
      employee.facultyType || '',
      employee.primarySubject || '',
      employee.branchName || '',
      docs.length,
      verifiedCount,
      pendingCount,
      docs.some((doc) => doc.documentType === 'DMC / Academic Transcript') ? 'Yes' : 'No',
      docs.some((doc) => doc.documentType === 'Joining Report / Joining Letter') ? 'Yes' : 'No',
    ]);
    const escapeCsv = (value: unknown) => {
      const text = String(value ?? '');
      return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `SGPC_Staff_Directory_${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Staff directory exported', description: `${staffDirectoryRows.length} staff record(s) exported with document-compliance summary.` });
  };

  const handleOpenPreview = (doc: StaffDocument) => {
    setSelectedDoc(doc);
    setPreviewOpen(true);
  };

  const formatDateStr = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    try {
      const d = parseISO(dateStr);
      return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 w-full max-w-none text-slate-900 dark:text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Human Resources & Personnel Records
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-4xl text-foreground">
            Staff Documents &amp; Data Hub
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm max-w-3xl">
            Upload and audit official staff academic DMCs, joining reports, appointment orders, and institutional credential records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canRequestDossierUpdates && <RequestProfileUpdateDialog />}
          <Link href="/dashboard/user-management?tab=onboard">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-xl font-bold text-xs border-primary/30 text-primary hover:bg-primary/10 shadow-sm gap-1.5"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Onboard Staff User</span>
            </Button>
          </Link>
          <DownloadSignupCodesDialog />
          <BulkUpdateStaffDossierDialog />
          <AddStaffDossierDialog />
          <UploadStaffDocumentDialog />
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Total Documents */}
        <Card className="rounded-3xl border shadow-md bg-card overflow-hidden">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Total Staff Records
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <FileText className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tracking-tight text-foreground">
              {allDocs.length}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Across {employees?.length || 0} roster personnel
            </p>
          </CardContent>
        </Card>

        {/* Pending Verification */}
        <Card className="rounded-3xl border shadow-md bg-amber-500/5 border-amber-500/30 overflow-hidden">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400">
              Pending Audit
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center animate-pulse">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tracking-tight text-amber-700 dark:text-amber-400">
              {pendingDocs.length}
            </div>
            <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase">
              Awaiting branch verification
            </p>
          </CardContent>
        </Card>

        {/* Verified Documents */}
        <Card className="rounded-3xl border shadow-md bg-emerald-500/5 border-emerald-500/30 overflow-hidden">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
              Verified & Approved
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tracking-tight text-emerald-700 dark:text-emerald-400">
              {verifiedDocs.length}
            </div>
            <p className="text-[11px] font-bold text-emerald-600/80 dark:text-emerald-400 mt-1">
              Officially sealed in service dossier
            </p>
          </CardContent>
        </Card>

        {/* Action Required / Rejected */}
        <Card className="rounded-3xl border shadow-md bg-card overflow-hidden">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Action Required
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center">
              <XCircle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tracking-tight text-destructive">
              {rejectedDocs.length}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Rejection notice sent for correction
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs Layout */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-12 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
            {canVerify && (
              <TabsTrigger
                value="staff-verification"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Verification Workflow</span>
              </TabsTrigger>
            )}

            {canVerify && (
              <TabsTrigger
                value="verification-desk"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-amber-600 data-[state=active]:shadow-sm"
              >
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                <span>Verification Desk</span>
                {pendingDocs.length > 0 && (
                  <span className="bg-amber-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full ml-1 animate-pulse">
                    {pendingDocs.length}
                  </span>
                )}
              </TabsTrigger>
            )}

            {canVerify && (
              <TabsTrigger
                value="all-documents"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <FileText className="h-3.5 w-3.5 text-primary" />
                <span>All Documents ({allDocs.length})</span>
              </TabsTrigger>
            )}

            {!isBranch && (
              <TabsTrigger
                value="my-dossier"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-600 data-[state=active]:shadow-sm"
              >
                <User className="h-3.5 w-3.5 text-emerald-500" />
                <span>My Submissions ({myDocs.length})</span>
              </TabsTrigger>
            )}

            {canVerify && (
              <TabsTrigger
                value="staff-directory"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
              >
                <Users className="h-3.5 w-3.5 text-indigo-500" />
                <span>Staff Directory</span>
              </TabsTrigger>
            )}

            {canVerify && (
              <TabsTrigger
                value="roster-dossier"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
              >
                <FileCheck className="h-3.5 w-3.5 text-indigo-500" />
                <span>Staff Dossier Matrix</span>
              </TabsTrigger>
            )}

            <TabsTrigger
              value="profile-updates"
              className="flex-1 min-w-[140px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-amber-600 data-[state=active]:shadow-sm"
            >
              <UserCheck className="h-3.5 w-3.5 text-amber-500" />
              <span>Data Correction Requests</span>
              {(staffProfileUpdateRequests || []).filter(r => r.status === 'Pending' || r.status === 'HR_Verified').length > 0 && (
                <span className="bg-amber-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full ml-1 animate-pulse">
                  {(staffProfileUpdateRequests || []).filter(r => r.status === 'Pending' || r.status === 'HR_Verified').length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 0: Staff Verification Workflow (Staff ID -> HR -> Branch Desk) */}
        {canVerify && (
          <TabsContent value="staff-verification" className="space-y-6 m-0">
            <StaffVerificationDashboard />
          </TabsContent>
        )}

        {/* Tab 1: Verification Desk (Action Queue for Verifiers) */}
        {canVerify && (
          <TabsContent value="verification-desk" className="space-y-6 m-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-black tracking-tight text-foreground">
                  Pending Verification Queue
                </h3>
                <p className="text-xs font-semibold text-muted-foreground">
                  Review submitted DMC transcripts, joining reports, and credential scans.
                </p>
              </div>
              {pendingDocs.length > 0 && (
                <Button
                  onClick={async () => {
                    setIsBulkVerifying(true);
                    let count = 0;
                    for (const doc of pendingDocs) {
                      try {
                        await verifyStaffDocument(doc.id, 'Verified', 'Batch verified via Dossier Hub.');
                        count++;
                      } catch (_) {}
                    }
                    setIsBulkVerifying(false);
                    toast({
                      title: 'Batch Verification Completed',
                      description: `Officially verified and sealed ${count} staff credential document(s).`,
                    });
                  }}
                  disabled={isBulkVerifying}
                  className="h-10 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-lg active:scale-95 transition-all"
                >
                  {isBulkVerifying ? (
                    <>
                      <Clock className="h-4 w-4 animate-spin" />
                      <span>Verifying Queue...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Bulk Verify All ({pendingDocs.length})</span>
                    </>
                  )}
                </Button>
              )}
            </div>

            {pendingDocs.length === 0 ? (
              <Card className="rounded-3xl border-dashed p-12 text-center space-y-3 bg-muted/10">
                <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-base font-black text-foreground">All Submissions Verified</h4>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    There are no pending documents in the queue. Newly uploaded staff documents will appear here automatically.
                  </p>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {pendingDocs.map((doc) => (
                  <Card
                    key={doc.id}
                    className="rounded-3xl border-2 border-amber-500/30 bg-card hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
                  >
                    <CardHeader className="p-5 pb-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className="font-black text-[9px] uppercase tracking-wider px-2 py-0.5 bg-muted"
                        >
                          {doc.documentType}
                        </Badge>
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[9px] font-black uppercase">
                          <Clock className="h-2.5 w-2.5 mr-1" /> Pending Review
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-black text-foreground line-clamp-1">
                        {doc.documentTitle}
                      </CardTitle>
                      <CardDescription className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <User className="h-3 w-3 text-muted-foreground" />
                        <span className="font-black">{doc.staffName}</span>
                        {doc.designation && <span className="text-muted-foreground font-medium">({doc.designation})</span>}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="p-5 pt-0 space-y-3">
                      <div className="bg-muted/40 p-3 rounded-2xl text-[11px] space-y-1 border">
                        {doc.documentNumber && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground font-medium">Roll / Ref:</span>
                            <span className="font-mono font-bold text-foreground">{doc.documentNumber}</span>
                          </div>
                        )}
                        {doc.issueDate && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground font-medium">Issued:</span>
                            <span className="font-bold text-foreground">{formatDateStr(doc.issueDate)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-muted-foreground font-medium">Uploaded:</span>
                          <span className="font-bold text-foreground">{formatDateStr(doc.uploadedAt)}</span>
                        </div>
                      </div>

                      {doc.remarks && (
                        <p className="text-[11px] text-muted-foreground italic line-clamp-2">
                          "{doc.remarks}"
                        </p>
                      )}
                    </CardContent>

                    <div className="p-5 pt-0 border-t mt-auto flex items-center gap-2">
                      <Button
                        onClick={() => handleOpenPreview(doc)}
                        className="flex-1 rounded-xl font-black uppercase text-xs tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md h-10 gap-1.5"
                      >
                        <Eye className="h-4 w-4" />
                        <span>Audit & Verify</span>
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {/* Tab 2: All Documents Master Registry */}
        <TabsContent value="all-documents" className="space-y-6 m-0">
          {/* Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white/80 dark:bg-slate-900/80 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search by staff name, document title, roll number..."
                className="pl-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 font-bold border-none h-9 text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="rounded-xl font-bold text-xs h-9 w-[180px] bg-slate-100/80 dark:bg-slate-800/80 border-none">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="DMC / Academic Transcript">DMC / Transcripts</SelectItem>
                  <SelectItem value="Joining Report / Joining Letter">Joining Reports</SelectItem>
                  <SelectItem value="Appointment / Offer Letter">Appointment Orders</SelectItem>
                  <SelectItem value="Degree / Diploma Certificate">Degree / Scrolls</SelectItem>
                  <SelectItem value="Identity Proof (Aadhaar / Voter ID)">Identity Proofs</SelectItem>
                  <SelectItem value="PAN Card">PAN Cards</SelectItem>
                  <SelectItem value="Experience / Relieving Certificate">Experience Orders</SelectItem>
                  <SelectItem value="Bank Passbook / Cancelled Cheque">Bank Passbooks</SelectItem>
                  <SelectItem value="Other Official Document">Other Official Docs</SelectItem>
                </SelectContent>
              </Select>

              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="rounded-xl font-bold text-xs h-9 w-[140px] bg-slate-100/80 dark:bg-slate-800/80 border-none">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Verified">Verified</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Master List Grid */}
          {filteredDocs.length === 0 ? (
            <div className="text-center py-16 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
              <FileText className="h-12 w-12 text-muted-foreground/40 mx-auto" />
              <div className="space-y-1">
                <h4 className="text-sm font-black uppercase text-foreground">No Matching Documents</h4>
                <p className="text-xs text-muted-foreground">
                  Try adjusting your search terms or filters, or upload a new staff credential document.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredDocs.map((doc) => (
                <Card
                  key={doc.id}
                  className="rounded-3xl border bg-card hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
                >
                  <CardHeader className="p-5 pb-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className="font-black text-[9px] uppercase tracking-wider px-2 py-0.5 bg-muted"
                      >
                        {doc.documentType}
                      </Badge>
                      {doc.status === 'Verified' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[9px] font-black uppercase">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Verified
                        </Badge>
                      ) : doc.status === 'Rejected' ? (
                        <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-[9px] font-black uppercase">
                          <XCircle className="h-3 w-3 mr-1" /> Action Req
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[9px] font-black uppercase">
                          <Clock className="h-3 w-3 mr-1" /> Pending
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base font-black text-foreground line-clamp-1">
                      {doc.documentTitle}
                    </CardTitle>
                    <CardDescription className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <User className="h-3 w-3 text-muted-foreground" />
                      <span className="font-black">{doc.staffName}</span>
                      {doc.designation && <span className="text-muted-foreground font-medium">({doc.designation})</span>}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 space-y-2.5">
                    <div className="bg-muted/40 p-3 rounded-2xl text-[11px] space-y-1 border">
                      {doc.documentNumber && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground font-medium">Roll / Ref:</span>
                          <span className="font-mono font-bold text-foreground">{doc.documentNumber}</span>
                        </div>
                      )}
                      {doc.issueDate && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground font-medium">Issued:</span>
                          <span className="font-bold text-foreground">{formatDateStr(doc.issueDate)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground font-medium">Uploaded:</span>
                        <span className="font-bold text-foreground">{formatDateStr(doc.uploadedAt)}</span>
                      </div>
                    </div>

                    {doc.rejectionReason && (
                      <div className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-[10px] font-bold text-destructive">
                        Reason: {doc.rejectionReason}
                      </div>
                    )}
                  </CardContent>

                  <div className="p-5 pt-0 border-t mt-auto flex items-center justify-between gap-2">
                    <span className="text-[10px] text-muted-foreground font-semibold">
                      By {doc.uploadedByName}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenPreview(doc)}
                      className="rounded-xl font-bold text-xs gap-1.5 shadow-sm h-8"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Tab 3: My Personal Dossier */}
        <TabsContent value="my-dossier" className="space-y-6 m-0">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-primary/5 p-6 rounded-3xl border border-primary/20">
            <div className="space-y-1">
              <h3 className="text-xl font-black tracking-tight text-foreground">
                My Official Personnel Dossier
              </h3>
              <p className="text-xs font-semibold text-muted-foreground">
                Track all your uploaded academic DMCs, joining reports, and official certificates.
              </p>
            </div>
            <UploadStaffDocumentDialog />
          </div>

          {myDocs.length === 0 ? (
            <div className="text-center py-16 border-2 border-dashed rounded-3xl space-y-4 bg-card">
              <GraduationCap className="h-14 w-14 text-muted-foreground/40 mx-auto" />
              <div className="space-y-1.5">
                <h4 className="text-base font-black text-foreground">You Haven't Uploaded Any Documents Yet</h4>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Please upload your 10th/12th DMC, Degree Certificates, and Duty Joining Report for institutional records.
                </p>
              </div>
              <UploadStaffDocumentDialog
                trigger={
                  <Button className="rounded-2xl font-black uppercase text-xs tracking-wider bg-primary text-white shadow-lg h-11 px-6 gap-2">
                    <Upload className="h-4 w-4" />
                    <span>Upload First Document</span>
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {myDocs.map((doc) => (
                <Card
                  key={doc.id}
                  className="rounded-3xl border bg-card hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
                >
                  <CardHeader className="p-5 pb-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-black text-[9px] uppercase px-2 py-0.5 bg-muted">
                        {doc.documentType}
                      </Badge>
                      {doc.status === 'Verified' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[9px] font-black uppercase">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Verified
                        </Badge>
                      ) : doc.status === 'Rejected' ? (
                        <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-[9px] font-black uppercase">
                          <XCircle className="h-3 w-3 mr-1" /> Re-upload Needed
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-blue-100 text-blue-700 font-bold border-blue-200">
                          <Clock className="h-3 w-3 mr-1" /> Pending Branch
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base font-black text-foreground line-clamp-1">
                      {doc.documentTitle}
                    </CardTitle>
                    <CardDescription className="text-xs font-semibold text-muted-foreground">
                      Uploaded on {formatDateStr(doc.uploadedAt)}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 space-y-2.5">
                    {doc.rejectionReason && (
                      <div className="p-3 rounded-2xl bg-destructive/10 border border-destructive/20 text-xs font-bold text-destructive space-y-1">
                        <div className="flex items-start gap-2 text-xs font-bold text-slate-500">
                          <AlertCircle className="h-3.5 w-3.5 text-blue-500 mt-0.5" />
                          <span>Branch Feedback:</span>
                        </div>
                        <p className="font-medium text-[11px]">{doc.rejectionReason}</p>
                      </div>
                    )}
                    {doc.verificationRemarks && doc.status === 'Verified' && (
                      <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Remarks: {doc.verificationRemarks}
                      </div>
                    )}
                  </CardContent>

                  <div className="p-5 pt-0 border-t mt-auto flex items-center justify-between gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenPreview(doc)}
                      className="rounded-xl font-bold text-xs gap-1.5 shadow-sm h-8"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View File</span>
                    </Button>

                    {doc.status === 'Rejected' && (
                      <UploadStaffDocumentDialog
                        preselectedDocType={doc.documentType as StaffDocumentType}
                        trigger={
                          <Button
                            size="sm"
                            className="rounded-xl font-black uppercase text-[10px] bg-primary text-white h-8 px-3"
                          >
                            Resubmit
                          </Button>
                        }
                      />
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Staff Directory: search, filter, and export operational staff records */}
        {canVerify && (
          <TabsContent value="staff-directory" className="space-y-5 m-0">
            <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="text-lg font-black tracking-tight">Staff Directory & Compliance</h3>
                  <p className="text-xs text-muted-foreground">Find personnel quickly, identify missing joining/DMC records, and export a filtered directory for branch follow-up.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-xl font-bold text-xs">
                    <Link href="/dashboard/user-management?tab=onboard"><UserCheck className="mr-2 h-3.5 w-3.5" />Onboard Staff</Link>
                  </Button>
                  <Button size="sm" onClick={exportStaffDirectory} className="h-9 rounded-xl font-bold text-xs">
                    <Download className="mr-2 h-3.5 w-3.5" />Export Filtered CSV
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Roster in View</p>
                  <p className="mt-1 text-2xl font-black">{staffDirectoryRows.length}</p>
                </div>
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Missing Core Documents</p>
                  <p className="mt-1 text-2xl font-black">{(employees || []).filter((employee) => {
                    const docs = allDocs.filter((doc) => doc.employeeId === employee.id || doc.staffName.toLowerCase() === employee.name.toLowerCase());
                    return !docs.some((doc) => doc.documentType === 'DMC / Academic Transcript') || !docs.some((doc) => doc.documentType === 'Joining Report / Joining Letter');
                  }).length}</p>
                </div>
                <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">Pending Documents</p>
                  <p className="mt-1 text-2xl font-black">{allDocs.filter((doc) => doc.status === 'Pending').length}</p>
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Verified Documents</p>
                  <p className="mt-1 text-2xl font-black">{verifiedDocs.length}</p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input value={rosterSearch} onChange={(event) => setRosterSearch(event.target.value)} placeholder="Search name, staff ID, designation, subject, branch..." className="h-10 rounded-xl pl-9 text-sm" />
                </div>
                <Select value={rosterFilter} onValueChange={(value) => setRosterFilter(value as typeof rosterFilter)}>
                  <SelectTrigger className="h-10 w-full rounded-xl sm:w-[220px]">
                    <Filter className="mr-2 h-3.5 w-3.5" />
                    <SelectValue placeholder="Filter staff" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All staff</SelectItem>
                    <SelectItem value="needs-documents">Missing core documents</SelectItem>
                    <SelectItem value="has-pending">Has pending documents</SelectItem>
                    <SelectItem value="verified">All submitted docs verified</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-3">
                <div>
                  <h4 className="text-sm font-black">Personnel register</h4>
                  <p className="text-[11px] text-muted-foreground">Operational staff information only; sensitive payroll and identity numbers are not shown in this directory.</p>
                </div>
                <Badge variant="outline">{staffDirectoryRows.length} records</Badge>
              </div>
              {staffDirectoryRows.length === 0 ? (
                <div className="p-12 text-center">
                  <Users className="mx-auto h-10 w-10 text-muted-foreground/40" />
                  <p className="mt-3 text-sm font-bold">No staff match these filters</p>
                  <p className="mt-1 text-xs text-muted-foreground">Try a different search or choose All staff.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left text-xs">
                    <thead className="border-b bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-black">Staff member</th>
                        <th className="px-4 py-3 font-black">Designation / subject</th>
                        <th className="px-4 py-3 font-black">Employment</th>
                        <th className="px-4 py-3 font-black">Documents</th>
                        <th className="px-4 py-3 font-black">Core records</th>
                        <th className="px-4 py-3 text-right font-black">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {staffDirectoryRows.map(({ employee, docs, verifiedCount, pendingCount, requiredDocsPresent }) => (
                        <tr key={employee.id} className="transition-colors hover:bg-muted/20">
                          <td className="px-4 py-3">
                            <div className="font-bold">{employee.name}</div>
                            <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{employee.staffId || employee.employeeId || employee.id}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold">{employee.designation || 'Not specified'}</div>
                            {employee.primarySubject && <div className="mt-0.5 text-[10px] text-muted-foreground">{employee.primarySubject}</div>}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline">{employee.contractType || 'Regular'}</Badge>
                            {employee.facultyType && <div className="mt-1 text-[10px] text-muted-foreground">{employee.facultyType}</div>}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold">{docs.length} total · {verifiedCount} verified</div>
                            {pendingCount > 0 && <div className="mt-1 text-[10px] font-bold text-amber-700 dark:text-amber-400">{pendingCount} pending review</div>}
                          </td>
                          <td className="px-4 py-3">
                            <Badge className={requiredDocsPresent ? 'bg-emerald-600 text-white' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'}>
                              {requiredDocsPresent ? 'Core docs present' : 'Missing DMC / joining'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-2">
                              <StaffDossierDialog employee={employee} trigger={<Button size="sm" variant="outline" className="h-8 rounded-lg text-[11px]"><Eye className="mr-1.5 h-3 w-3" />Dossier</Button>} />
                              <AddStaffDossierDialog employeeToEdit={employee} trigger={<Button size="sm" className="h-8 rounded-lg text-[11px]">Edit</Button>} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>
        )}

        {/* Tab 4: Staff Roster Dossier Matrix */}
        <TabsContent value="roster-dossier" className="space-y-6 m-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-black tracking-tight text-foreground">
                Staff Personnel Dossier Checklist
              </h3>
              <p className="text-xs font-semibold text-muted-foreground">
                Complete compliance overview for all registered branch employees.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DownloadSignupCodesDialog />
              <AddStaffDossierDialog />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(employees || []).map((emp) => {
              const empDocs = allDocs.filter(
                (d) =>
                  d.employeeId === emp.id ||
                  d.staffName.toLowerCase() === emp.name.toLowerCase()
              );
              const verified = empDocs.filter((d) => d.status === 'Verified').length;
              const pending = empDocs.filter((d) => d.status === 'Pending').length;
              const hasDmc = empDocs.some((d) => d.documentType === 'DMC / Academic Transcript');
              const hasJoining = empDocs.some((d) => d.documentType === 'Joining Report / Joining Letter');

              return (
                <Card
                  key={emp.id}
                  className="rounded-3xl border bg-card hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
                >
                  <CardHeader className="p-5 pb-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="font-black text-[9px] uppercase px-2 py-0.5 bg-muted">
                        {emp.contractType || 'Regular'}
                      </Badge>
                      <Badge
                        className={`text-[9px] font-black uppercase ${
                          verified > 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {empDocs.length} Docs ({verified} Verified)
                      </Badge>
                    </div>
                    <CardTitle className="text-base font-black text-foreground flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span>{emp.name}</span>
                        {emp.signupCode && (
                          <Badge variant="outline" className="font-mono text-[9px] font-black uppercase text-indigo-700 bg-indigo-50 border-indigo-200">
                            {emp.signupCode}
                          </Badge>
                        )}
                      </div>
                      {emp.amritdhariStatus === 'Amritdhari' && (
                        <Badge className="bg-indigo-500/15 text-indigo-700 text-[8px] font-black uppercase py-0">
                          Amritdhari
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="text-xs font-semibold text-muted-foreground space-y-0.5">
                      <div>{emp.designation || 'Staff'}</div>
                      {emp.fatherOrHusbandName && (
                        <div className="text-[10px] text-muted-foreground font-medium italic truncate">
                          s/o or w/o {emp.fatherOrHusbandName}
                        </div>
                      )}
                      {(emp.facultyType === 'Teaching' || (!emp.facultyType && emp.primarySubject && !emp.isDriver)) && emp.primarySubject && (
                        <div className="text-[10px] text-primary font-bold">
                          Subject: {emp.primarySubject}
                        </div>
                      )}
                      {(emp.facultyType === 'Driver' || emp.isDriver || emp.designation?.toLowerCase().includes('driver')) && (
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                          🚐 Van: {emp.assignedVehicleRegistration || 'Assigned Driver'} {emp.assignedVehicleModel ? `(${emp.assignedVehicleModel})` : ''}
                        </div>
                      )}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 space-y-3">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div
                        className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                          hasDmc ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-muted/30 border-dashed opacity-70'
                        }`}
                      >
                        <GraduationCap className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="font-bold">DMC: {hasDmc ? 'Present' : 'Missing'}</span>
                      </div>
                      <div
                        className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                          hasJoining ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-muted/30 border-dashed opacity-70'
                        }`}
                      >
                        <FileCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="font-bold">Joining: {hasJoining ? 'Present' : 'Missing'}</span>
                      </div>
                    </div>

                    <div className="text-[11px] font-bold bg-emerald-50/60 dark:bg-emerald-950/20 px-2.5 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-between">
                      <span className="uppercase text-[9px] font-black tracking-wider text-emerald-700 dark:text-emerald-400">
                        {emp.calculationSource || 'Basic'} Rate
                      </span>
                      <span className="font-black text-emerald-800 dark:text-emerald-300">
                        {inrFormatter.format(Number(emp.amount) || 0)}
                      </span>
                    </div>

                    {emp.epfUan && (
                      <div className="text-[10px] font-mono text-emerald-700 font-bold bg-emerald-50/60 px-2 py-1 rounded-lg border border-emerald-100 flex items-center justify-between">
                        <span className="uppercase text-[8px] font-black tracking-wider">UAN:</span>
                        <span>{emp.epfUan}</span>
                      </div>
                    )}
                  </CardContent>

                  <div className="p-5 pt-0 border-t mt-auto flex items-center justify-between gap-2">
                    <StaffDossierDialog
                      employee={emp}
                      trigger={
                        <Button
                          size="sm"
                          className="flex-1 rounded-xl font-bold text-xs gap-1.5 shadow-sm h-9 bg-primary text-white"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>SGPC Dossier</span>
                        </Button>
                      }
                    />
                    <AddStaffDossierDialog
                      employeeToEdit={emp}
                      trigger={
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-xl font-bold text-xs gap-1 shadow-sm h-9 px-3 border-slate-300"
                        >
                          <span>Edit</span>
                        </Button>
                      }
                    />
                    <EmployeeDocumentsDialog
                      employee={emp}
                      trigger={
                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-xl font-bold text-xs gap-1 shadow-sm h-9 px-3"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Docs ({empDocs.length})</span>
                        </Button>
                      }
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Tab 5: Data Correction & Multi-Tier Approvals */}
        <TabsContent value="profile-updates" className="space-y-6 m-0">
          <ProfileUpdatesApprovalTab />
        </TabsContent>
      </Tabs>

      {/* Preview and Verification Modal */}
      <StaffDocumentPreviewDialog
        document={selectedDoc}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </div>
  );
}
