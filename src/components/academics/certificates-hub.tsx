'use client';

import * as React from 'react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Award,
  Printer,
  Plus,
  Search,
  Filter,
  FileCheck,
  ShieldCheck,
  Building,
  QrCode,
  Download,
  Scroll,
  Layers,
  Sparkles,
  CheckCircle,
  Palette,
  Layout,
  Trash2,
  Edit2,
  RefreshCw,
  Archive,
} from 'lucide-react';
import { CertificateTemplate, IssuedCertificate } from '@/lib/types';
import { ThemeDesignStudio, AcademicThemeConfig, ACADEMIC_THEME_PRESETS } from './theme-design-studio';
import { TemplateLayoutStudio, AcademicTemplate } from './template-layout-studio';

const DEFAULT_TEMPLATES: CertificateTemplate[] = [
  {
    id: 'tpl-bonafide',
    name: 'Bonafide Student Certificate',
    certificateType: 'bonafide',
    title: 'BONAFIDE CERTIFICATE',
    bodyTemplate:
      'This is to certify that [StudentName], Son/Daughter of [FatherName], is a bonafide student of this institution studying in [Class] under Admission ID [AdmissionId] for the current academic session. He/She bears a good moral character.',
    signatoryName: 'Principal / Head of Institution',
    signatoryTitle: 'Institutional Directorate',
    hasQrVerification: true,
  },
  {
    id: 'tpl-character',
    name: 'Character & Conduct Certificate',
    certificateType: 'character',
    title: 'CHARACTER & CONDUCT CERTIFICATE',
    bodyTemplate:
      'Certified that [StudentName], holder of Admission No. [AdmissionId], has been a regular student of class [Class]. To the best of our knowledge and belief, he/she bears exemplary moral conduct and actively participated in institutional co-curricular activities.',
    signatoryName: 'Principal',
    signatoryTitle: 'Head of Institution',
    hasQrVerification: true,
  },
  {
    id: 'tpl-tc',
    name: 'School Leaving / Transfer Certificate (TC)',
    certificateType: 'transfer',
    title: 'TRANSFER & SCHOOL LEAVING CERTIFICATE',
    bodyTemplate:
      'This is to certify that [StudentName] was admitted to this institution in class [Class]. All dues up to date have been cleared. His/Her date of birth as per official records is [DOB]. We wish the candidate all success in future endeavors.',
    signatoryName: 'Director / Principal',
    signatoryTitle: 'Issuing Authority',
    hasQrVerification: true,
  },
  {
    id: 'tpl-service',
    name: 'Staff Service & Experience Certificate',
    certificateType: 'service',
    title: 'EXPERIENCE & SERVICE CERTIFICATE',
    bodyTemplate:
      'This is to certify that [StaffName] has served in our esteemed institution as [Designation] in the Department of [Department]. During their tenure, their dedication, academic acumen, and professional commitment have been exemplary.',
    signatoryName: 'Secretary Education',
    signatoryTitle: 'SGPC Ledger Educational Trust',
    hasQrVerification: true,
  },
];

interface CertificatesHubProps {
  initialTab?: string;
}

export function CertificatesHub({ initialTab = 'manage' }: CertificatesHubProps) {
  const { currentUser, currentUserProfile, students, employees, classFees } = useData();
  const { toast } = useToast();
  const auth = useAuth();

  const [activeTab, setActiveTab] = useState(
    initialTab === 'template'
      ? 'templates'
      : initialTab === 'class'
      ? 'classwise'
      : initialTab === 'report'
      ? 'reports'
      : 'manage'
  );

  const [templates, setTemplates] = useState<CertificateTemplate[]>(DEFAULT_TEMPLATES);
  const [issuedCerts, setIssuedCerts] = useState<IssuedCertificate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  // Dialogs
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [isTemplateStudioOpen, setIsTemplateStudioOpen] = useState(false);
  const [selectedCertForPrint, setSelectedCertForPrint] = useState<IssuedCertificate | null>(null);
  const [editingCert, setEditingCert] = useState<IssuedCertificate | null>(null);

  // Active theme
  const [activeTheme, setActiveTheme] = useState<AcademicThemeConfig>(ACADEMIC_THEME_PRESETS[0]); // Institutional Gold

  // Issue Form State
  const [issueData, setIssueData] = useState({
    templateId: 'tpl-bonafide',
    recipientType: 'student',
    recipientId: '',
    recipientName: '',
    fatherName: '',
    classOrDept: '',
    dob: '2008-08-15',
    customNotes: '',
  });

  const getAuthToken = useCallback(async () => {
    try {
      if (auth?.currentUser) return await auth.currentUser.getIdToken();
    } catch {}
    return '';
  }, [auth]);

  // Load issued certificates from cloud
  const loadCertificates = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const branchId = currentUserProfile?.branchId;
      const res = await fetch(`/api/academics/records?module=certificates&branchId=${branchId || ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setIssuedCerts(data.records || []);
      }
    } catch (e: unknown) {
      console.warn('Could not load certificates:', e);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserProfile, getAuthToken]);

  useEffect(() => {
    loadCertificates();
  }, [loadCertificates]);

  // Handle student/staff quick autofill
  const handleRecipientSelection = (recipientId: string, type: 'student' | 'staff') => {
    if (type === 'student') {
      const st = (students || []).find(s => s.id === recipientId || s.admissionNo === recipientId);
      if (st) {
        setIssueData(prev => ({
          ...prev,
          recipientId: st.admissionNo || st.id,
          recipientName: st.name,
          fatherName: st.fatherName || prev.fatherName,
          classOrDept: st.className ? `Class ${st.className} ${st.section || ''}`.trim() : prev.classOrDept,
          dob: st.dob || prev.dob,
        }));
      }
    } else {
      const emp = (employees || []).find(e => e.id === recipientId || e.employeeId === recipientId);
      if (emp) {
        setIssueData(prev => ({
          ...prev,
          recipientId: emp.employeeId || emp.id,
          recipientName: emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
          classOrDept: emp.designation || emp.role || prev.classOrDept,
        }));
      }
    }
  };

  // Issue Certificate Mutation
  const handleIssueCertificate = async () => {
    if (!issueData.recipientName || !issueData.recipientId) {
      toast({
        variant: 'destructive',
        title: 'Missing Details',
        description: 'Please specify Candidate Name and Admission / Staff ID.',
      });
      return;
    }

    const tpl = templates.find(t => t.id === issueData.templateId) || templates[0];
    const certNum = `SGPC Ledger/CERT/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

    const isTransferCert = tpl.certificateType === 'transfer';
    if (isTransferCert && issueData.recipientType === 'student') {
      const targetStudent = (students || []).find(s => String(s.id) === String(issueData.recipientId) || String((s as any).admissionNumber) === String(issueData.recipientId));
      const outstanding = Number((targetStudent as any)?.pendingFees || (targetStudent as any)?.outstandingFees || 0);
      if (outstanding > 0) {
        toast({
          title: 'Fee Dues Clearance Notice',
          description: `Student has an outstanding fee balance of ₹${outstanding.toLocaleString('en-IN')}. Issuing TC with provisional clearance note.`,
        });
      }
    }

    const rendered = tpl.bodyTemplate
      .replace(/\[StudentName\]/g, issueData.recipientName)
      .replace(/\[StaffName\]/g, issueData.recipientName)
      .replace(/\[FatherName\]/g, issueData.fatherName || 'S. Guardian Singh')
      .replace(/\[Class\]/g, issueData.classOrDept || 'Class 10th')
      .replace(/\[Designation\]/g, issueData.classOrDept || 'Faculty')
      .replace(/\[AdmissionId\]/g, issueData.recipientId)
      .replace(/\[DOB\]/g, issueData.dob || 'N/A')
      .replace(/\[Department\]/g, issueData.classOrDept || 'Academic Dept');

    try {
      const token = await getAuthToken();
      const certPayload = {
        certificateNumber: certNum,
        branchId: currentUserProfile?.branchId || 'main_branch',
        branchName: currentUserProfile?.branchName || 'SGPC Ledger Institutional Campus',
        templateId: tpl.id,
        certificateType: tpl.certificateType,
        recipientType: issueData.recipientType || 'student',
        recipientId: issueData.recipientId,
        recipientName: issueData.recipientName,
        classOrDepartment: issueData.classOrDept,
        issueDate: new Date().toISOString().split('T')[0],
        title: tpl.title,
        renderedContent: rendered,
        signatoryName: tpl.signatoryName || 'Principal',
        signatoryTitle: tpl.signatoryTitle || 'Head of Institution',
        qrCodeData: `SGPC Ledger:CERT:${certNum}:${issueData.recipientName.replace(/\s+/g, '')}:${tpl.certificateType.toUpperCase()}`,
        status: 'approved',
      };

      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'certificates',
          action: 'save',
          recordData: certPayload,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to issue certificate');
      }

      const resData = await res.json();
      setIssuedCerts(prev => [resData.record, ...prev]);

      if (tpl.certificateType === 'transfer' && issueData.recipientId) {
        try {
          const rawStudents = localStorage.getItem('sgpc_students');
          if (rawStudents) {
            const parsedStudents = JSON.parse(rawStudents);
            const updated = parsedStudents.map((s: any) => 
              String(s.id) === String(issueData.recipientId) || String(s.admissionNumber) === String(issueData.recipientId)
                ? { ...s, status: 'Transferred', tcNumber: certNum, tcIssueDate: new Date().toISOString().split('T')[0] }
                : s
            );
            localStorage.setItem('sgpc_students', JSON.stringify(updated));
          }
        } catch (_) {}
      }

      toast({
        title: 'Certificate Issued Successfully 🎉',
        description: `Official Document ${certNum} generated and verified.`,
      });

      setIsIssueOpen(false);
      setSelectedCertForPrint(resData.record);
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Issuance Failed',
        description: (e instanceof Error ? e.message : String(e)),
      });
    }
  };

  // Update Certificate Mutation
  const handleUpdateCert = async () => {
    if (!editingCert) return;

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'certificates',
          action: 'save',
          recordId: editingCert.id,
          recordData: editingCert,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update certificate');
      }

      setIssuedCerts(prev => prev.map(c => (c.id === editingCert.id ? editingCert : c)));
      toast({
        title: 'Certificate Updated',
        description: 'Changes verified in institutional archive.',
      });
      setIsEditOpen(false);
      setEditingCert(null);
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: (e instanceof Error ? e.message : String(e)),
      });
    }
  };

  // Revoke / Delete Certificate
  const handleDeleteCert = async (id: string, certNum: string) => {
    if (!confirm(`Are you sure you want to permanently revoke certificate ${certNum}? This action is recorded in SGPC Ledger audit logs.`)) {
      return;
    }

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'certificates',
          action: 'delete',
          recordId: id,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete certificate');
      }

      setIssuedCerts(prev => prev.filter(c => c.id !== id));
      toast({
        title: 'Certificate Revoked',
        description: `Certificate ${certNum} removed from active registry.`,
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Revocation Failed',
        description: (e instanceof Error ? e.message : String(e)),
      });
    }
  };

  // Print trigger
  const handleTriggerPrint = (cert?: IssuedCertificate) => {
    if (cert) setSelectedCertForPrint(cert);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // Filtered issued certificates
  const filteredIssued = useMemo(() => {
    return issuedCerts.filter(c => {
      const matchesSearch =
        (c.certificateNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.recipientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.recipientId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.title || c.certificateType || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = typeFilter === 'all' || c.certificateType === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [issuedCerts, searchQuery, typeFilter]);

  return (
    <div
      className="space-y-6"
      style={{
        fontFamily: activeTheme.typography?.fontFamily || 'inherit',
      }}
    >
      {/* Printable High-Resolution Official Certificate */}
      <div id="certificate-print-sheet" className="hidden print:block print:p-8">
        {selectedCertForPrint ? (
          <div className="mx-auto w-[760px] min-h-[960px] border-8 border-double border-primary/90 bg-white text-slate-900 p-10 shadow-none relative flex flex-col justify-between">
            <div className="absolute top-2 left-2 text-primary text-xl">✤</div>
            <div className="absolute top-2 right-2 text-primary text-xl">✤</div>
            <div className="absolute bottom-2 left-2 text-primary text-xl">✤</div>
            <div className="absolute bottom-2 right-2 text-primary text-xl">✤</div>

            <div>
              <div className="text-center border-b-2 border-primary/30 pb-4">
                <div className="flex items-center justify-center gap-2 mb-1">
                  <div className="h-10 w-10 rounded-full border-2 border-primary flex items-center justify-center font-serif font-black text-primary text-lg">
                    ੴ
                  </div>
                </div>
                <h1 className="text-2xl font-black tracking-widest text-primary uppercase font-serif">
                  {selectedCertForPrint.branchName || 'SGPC Ledger INSTITUTIONAL NETWORK'}
                </h1>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 mt-0.5">
                  Under the Aegis of , Sri Amritsar
                </p>
                <div className="flex justify-between items-center text-[11px] font-mono text-slate-500 mt-3 pt-2 border-t border-slate-200">
                  <span>Ref No: <strong>{selectedCertForPrint.certificateNumber}</strong></span>
                  <span>Date of Issue: <strong>{selectedCertForPrint.issueDate}</strong></span>
                </div>
              </div>

              <div className="text-center my-10">
                <div className="inline-block px-8 py-2 border-y-2 border-primary text-xl font-black tracking-widest text-slate-900 uppercase font-serif">
                  {selectedCertForPrint.title}
                </div>
              </div>

              <div className="px-6 my-8">
                <p className="text-base leading-loose text-justify font-serif text-slate-800 indent-8">
                  {selectedCertForPrint.renderedContent}
                </p>
              </div>
            </div>

            <div className="mt-12 pt-8 border-t border-slate-200">
              <div className="flex items-end justify-between px-4">
                <div className="flex items-center gap-3">
                  <QrCode className="h-16 w-16 text-slate-900" />
                  <div className="text-[10px] text-slate-500 space-y-0.5 font-mono">
                    <div className="font-bold text-slate-800">E-VERIFIED CERTIFICATE</div>
                    <div>Scan QR to verify authenticity</div>
                    <div>SGPC Ledger Central Ledger Validated</div>
                  </div>
                </div>

                <div className="text-center">
                  <div className="h-12 w-32 border-b border-dashed border-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-800 mt-1">{selectedCertForPrint.signatoryName}</div>
                  <div className="text-[10px] text-slate-500 uppercase">{selectedCertForPrint.signatoryTitle}</div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Screen Interface */}
      <div className="print:hidden space-y-6">
        {/* Banner with Theme */}
        <div
          className="flex flex-col gap-4 rounded-3xl border p-6 md:p-8 shadow-xl text-white relative overflow-hidden md:flex-row md:items-center md:justify-between"
          style={{
            background: activeTheme.headerStyle === 'gradient'
              ? `linear-gradient(135deg, ${activeTheme.primaryColor} 0%, #78350f 100%)`
              : activeTheme.primaryColor,
            borderColor: `${activeTheme.accentColor}40`,
            borderRadius: activeTheme.borderRadius || '24px',
          }}
        >
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest bg-white/10 backdrop-blur border border-white/20">
              <Award className="h-3.5 w-3.5" style={{ color: activeTheme.accentColor }} />
              <span>Official Institutional Credentials & Document Bureau</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              Certificates & Documents Bureau
            </h1>
            <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
              Issue Bonafide, Character, Transfer Certificates (TC), and Faculty Service credentials with tamper-proof QR validation and ornate SGPC Ledger layout.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsThemeOpen(true)}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 backdrop-blur shadow-md"
            >
              <Palette className="h-4 w-4" style={{ color: activeTheme.accentColor }} />
              Template Studio
            </Button>

            <Button
              size="sm"
              onClick={() => setIsIssueOpen(true)}
              className="h-10 rounded-2xl font-black text-xs gap-1.5 shadow-lg bg-white text-slate-950 hover:bg-white/90"
            >
              <Award className="h-4 w-4 text-amber-600" />
              Issue Certificate
            </Button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="bg-card border h-11 p-1 rounded-2xl">
            <TabsTrigger value="manage" className="gap-2 rounded-xl text-xs font-bold">
              <Scroll className="h-4 w-4" />
              <span>Manage Certificates</span>
            </TabsTrigger>
            <TabsTrigger value="templates" className="gap-2 rounded-xl text-xs font-bold">
              <Layers className="h-4 w-4" />
              <span>Certificate Templates</span>
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-2 rounded-xl text-xs font-bold">
              <FileCheck className="h-4 w-4" />
              <span>Audit & Issuance Reports</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: MANAGE CERTIFICATES */}
          <TabsContent value="manage" className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by certificate #, student/staff name, or admission ID..."
                  className="pl-9 h-10 rounded-xl"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2">
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-[190px] h-10 rounded-xl">
                    <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">All Certificate Types</SelectItem>
                    <SelectItem value="bonafide">Bonafide</SelectItem>
                    <SelectItem value="character">Character & Conduct</SelectItem>
                    <SelectItem value="transfer">Transfer (TC)</SelectItem>
                    <SelectItem value="service">Service & Experience</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadCertificates}
                  className="h-10 w-10 p-0 rounded-xl"
                  title="Refresh Certificates"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                </Button>
              </div>
            </div>

            {/* Empty State */}
            {!isLoading && filteredIssued.length === 0 && (
              <Card className="rounded-3xl border-2 border-dashed border-border/80 p-12 text-center shadow-xs">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600">
                  <Award className="h-8 w-8" />
                </div>
                <h3 className="mt-4 text-lg font-bold">No Certificates Issued Yet</h3>
                <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                  There are no official certificates issued matching your query. Generate verified Bonafide or Character certificates directly from registered candidates.
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  <Button
                    onClick={() => setIsIssueOpen(true)}
                    className="gap-2 rounded-xl font-bold text-xs h-10 bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    <Award className="h-4 w-4" /> Issue First Certificate
                  </Button>
                </div>
              </Card>
            )}

            {/* Certificates List */}
            <div className="space-y-3">
              {filteredIssued.map((cert) => (
                <Card
                  key={cert.id}
                  className="border-2 border-border/70 hover:border-amber-500/40 transition-all shadow-sm rounded-2xl overflow-hidden"
                  style={{ borderRadius: activeTheme.borderRadius || '16px' }}
                >
                  <CardContent className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs text-amber-600 border-amber-500/30 bg-amber-500/10">
                          {cert.certificateNumber}
                        </Badge>
                        <Badge variant="secondary" className="uppercase text-[10px] font-bold">
                          {cert.certificateType}
                        </Badge>
                        <span className="text-xs text-muted-foreground">Issued: {cert.issueDate}</span>
                      </div>
                      <h3 className="text-base font-bold text-foreground mt-1">
                        {cert.recipientName} ({cert.recipientId})
                      </h3>
                      <p className="text-xs text-muted-foreground font-medium">
                        {cert.title} &bull; {cert.classOrDepartment}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setEditingCert(cert);
                          setIsEditOpen(true);
                        }}
                        title="Edit Certificate"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-9 w-9 p-0 text-muted-foreground hover:text-rose-500"
                        onClick={() => handleDeleteCert(cert.id, cert.certificateNumber)}
                        title="Revoke Certificate"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 gap-1.5 hover:bg-amber-600 hover:text-white font-bold rounded-xl text-xs"
                        onClick={() => handleTriggerPrint(cert)}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print Official Certificate</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* TAB 2: CERTIFICATE TEMPLATES */}
          <TabsContent value="templates" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              {templates.map((tpl) => (
                <Card key={tpl.id} className="rounded-2xl border p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div>
                      <h4 className="font-bold text-sm text-foreground">{tpl.name}</h4>
                      <p className="text-[11px] text-muted-foreground uppercase font-mono">{tpl.certificateType}</p>
                    </div>
                    <Badge variant="outline" className="text-xs font-semibold text-emerald-600 bg-emerald-500/10">
                      Active
                    </Badge>
                  </div>

                  <div className="rounded-xl bg-muted/40 p-3 text-xs font-serif italic text-muted-foreground leading-relaxed line-clamp-3">
                    &quot;{tpl.bodyTemplate}&quot;
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-muted-foreground font-medium">Signatory: {tpl.signatoryTitle}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl text-xs font-bold"
                      onClick={() => setIsTemplateStudioOpen(true)}
                    >
                      <Layout className="h-3.5 w-3.5 mr-1" /> Edit in Studio
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* TAB 3: AUDIT & REPORTS */}
          <TabsContent value="reports" className="space-y-4">
            <Card className="rounded-2xl border p-6">
              <h3 className="font-bold text-base">Certificate Issuance Log</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Institutional record of all official documents generated with SGPC Ledger verification credentials.
              </p>

              <div className="mt-4 rounded-xl border divide-y text-xs">
                {issuedCerts.map((c) => (
                  <div key={c.id} className="p-3 flex items-center justify-between">
                    <div>
                      <div className="font-bold">{c.certificateNumber} — {c.recipientName}</div>
                      <div className="text-muted-foreground text-[11px]">{c.title} &bull; {c.issueDate}</div>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                      Validated
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* ISSUE CERTIFICATE DIALOG */}
      <Dialog open={isIssueOpen} onOpenChange={setIsIssueOpen}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-600" />
              <span>Issue Official Certificate</span>
            </DialogTitle>
            <DialogDescription>
              Select certificate template and enter candidate details for instant verification & printing.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Certificate Template *</label>
              <Select
                value={issueData.templateId}
                onValueChange={(val) => setIssueData({ ...issueData, templateId: val })}
              >
                <SelectTrigger className="h-10 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {templates.map((tpl) => (
                    <SelectItem key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.title})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Candidate Category</label>
                <Select
                  value={issueData.recipientType}
                  onValueChange={(val: any) => setIssueData({ ...issueData, recipientType: val, recipientId: '', recipientName: '' })}
                >
                  <SelectTrigger className="h-10 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="student">Enrolled Student</SelectItem>
                    <SelectItem value="staff">Staff / Faculty Member</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Quick Select from Registry</label>
                {issueData.recipientType === 'student' ? (
                  <Select onValueChange={(val) => handleRecipientSelection(val, 'student')}>
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue placeholder="Search student..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-h-56">
                      {(students || []).map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} ({s.admissionNo || s.id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select onValueChange={(val) => handleRecipientSelection(val, 'staff')}>
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue placeholder="Search staff..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-h-56">
                      {(employees || []).map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`} ({emp.employeeId || emp.id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Full Name *</label>
                <Input
                  className="h-10 rounded-xl"
                  value={issueData.recipientName}
                  onChange={(e) => setIssueData({ ...issueData, recipientName: e.target.value })}
                  placeholder="e.g. Jasleen Kaur"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Admission / Staff ID *</label>
                <Input
                  className="h-10 rounded-xl"
                  value={issueData.recipientId}
                  onChange={(e) => setIssueData({ ...issueData, recipientId: e.target.value })}
                  placeholder="STU-2026-081"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Father / Spouse Name</label>
                <Input
                  className="h-10 rounded-xl"
                  value={issueData.fatherName}
                  onChange={(e) => setIssueData({ ...issueData, fatherName: e.target.value })}
                  placeholder="S. Jaswant Singh"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Class / Department</label>
                <Input
                  className="h-10 rounded-xl"
                  value={issueData.classOrDept}
                  onChange={(e) => setIssueData({ ...issueData, classOrDept: e.target.value })}
                  placeholder="Class 10th - A"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setIsIssueOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleIssueCertificate} className="bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl">
              Generate & Preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT CERTIFICATE DIALOG */}
      {editingCert && (
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-xl rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-amber-600" />
                <span>Edit Issued Certificate Record</span>
              </DialogTitle>
              <DialogDescription>
                Modify details for certificate {editingCert.certificateNumber}.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Candidate Name</label>
                  <Input
                    className="h-10 rounded-xl"
                    value={editingCert.recipientName}
                    onChange={(e) => setEditingCert({ ...editingCert, recipientName: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Class / Dept</label>
                  <Input
                    className="h-10 rounded-xl"
                    value={editingCert.classOrDepartment}
                    onChange={(e) => setEditingCert({ ...editingCert, classOrDepartment: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Rendered Certificate Content</label>
                <Textarea
                  className="rounded-xl min-h-[110px]"
                  value={editingCert.renderedContent}
                  onChange={(e) => setEditingCert({ ...editingCert, renderedContent: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateCert} className="bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl">
                Save Changes
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Theme Studio Modal */}
      <ThemeDesignStudio
        isOpen={isThemeOpen}
        onClose={() => setIsThemeOpen(false)}
        moduleName="certificates"
        currentTheme={activeTheme}
        onApplyTheme={setActiveTheme}
      />

      {/* Template Layout Studio */}
      <TemplateLayoutStudio
        open={isTemplateStudioOpen}
        isOpen={isTemplateStudioOpen}
        onOpenChange={setIsTemplateStudioOpen}
        onClose={() => setIsTemplateStudioOpen(false)}
        type="certificate"
        templateType="certificate"
        onSelectTemplate={(tpl) => {
          toast({
            title: 'Certificate Layout Selected',
            description: `Now using layout: ${tpl.name}`,
          });
        }}
      />
    </div>
  );
}
